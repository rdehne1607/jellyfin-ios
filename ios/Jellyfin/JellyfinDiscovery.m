/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

#import <React/RCTBridgeModule.h>
#import <arpa/inet.h>
#import <ifaddrs.h>
#import <net/if.h>
#import <poll.h>
#import <sys/socket.h>
#import <unistd.h>

@interface JellyfinDiscovery : NSObject <RCTBridgeModule>
@end

@implementation JellyfinDiscovery
RCT_EXPORT_MODULE()

+ (BOOL)requiresMainQueueSetup {
    return NO;
}

// Use the broadcast addresses of active IPv4 links, not a list of candidate hosts.
static BOOL sendQuery(int fd) {
    struct ifaddrs *interfaces = NULL;
    if (getifaddrs(&interfaces) != 0) return NO;
    const char query[] = "who is JellyfinServer?";
    const unsigned int required = IFF_UP | IFF_RUNNING | IFF_BROADCAST;
    BOOL sent = NO;
    for (struct ifaddrs *link = interfaces; link; link = link->ifa_next) {
        if ((link->ifa_flags & required) != required || (link->ifa_flags & IFF_LOOPBACK)
            || !link->ifa_dstaddr || link->ifa_dstaddr->sa_family != AF_INET) continue;
        struct sockaddr_in target = *(struct sockaddr_in *)link->ifa_dstaddr;
        target.sin_port = htons(7359);
        if (sendto(fd, query, sizeof(query) - 1, 0, (struct sockaddr *)&target, sizeof(target)) >= 0) {
            sent = YES;
        }
    }
    freeifaddrs(interfaces);
    return sent;
}

RCT_REMAP_METHOD(discover, discoverWithResolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
        int fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
        int enabled = 1;
        if (fd < 0 || setsockopt(fd, SOL_SOCKET, SO_BROADCAST, &enabled, sizeof(enabled)) != 0
            || !sendQuery(fd)) {
            if (fd >= 0) close(fd);
            reject(@"discovery_unavailable", @"Local server discovery is unavailable", nil);
            return;
        }

        NSMutableArray *servers = [NSMutableArray array];
        NSMutableSet *seen = [NSMutableSet set];
        struct pollfd descriptor = { .fd = fd, .events = POLLIN };
        NSTimeInterval deadline = NSProcessInfo.processInfo.systemUptime + 2.0;
        while (servers.count < 64) {
            int remaining = (int)((deadline - NSProcessInfo.processInfo.systemUptime) * 1000);
            if (remaining <= 0 || poll(&descriptor, 1, remaining) <= 0 || !(descriptor.revents & POLLIN)) break;
            @autoreleasepool {
                char buffer[4097];
                struct sockaddr_in source = {0};
                socklen_t length = sizeof(source);
                ssize_t bytes = recvfrom(fd, buffer, sizeof(buffer), MSG_DONTWAIT, (struct sockaddr *)&source, &length);
                if (bytes <= 0 || bytes > 4096 || source.sin_port != htons(7359)) continue;
                NSData *data = [NSData dataWithBytes:buffer length:(NSUInteger)bytes];
                NSDictionary *info = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
                if (![info isKindOfClass:NSDictionary.class]) continue;
                NSString *identifier = info[@"Id"], *name = info[@"Name"], *address = info[@"Address"];
                if (![identifier isKindOfClass:NSString.class] || identifier.length == 0 || identifier.length > 128
                    || ![name isKindOfClass:NSString.class] || name.length == 0 || name.length > 256
                    || ![address isKindOfClass:NSString.class] || [seen containsObject:identifier]) continue;
                NSURLComponents *url = [NSURLComponents componentsWithString:address];
                if (!url.host.length || !url.URL || url.user || url.password || url.query || url.fragment
                    || ![@[@"http", @"https"] containsObject:url.scheme.lowercaseString]) continue;
                [seen addObject:identifier];
                [servers addObject:@{@"id": identifier, @"name": name, @"address": url.URL.absoluteString}];
            }
        }
        close(fd);
        resolve(servers);
    });
}
@end
