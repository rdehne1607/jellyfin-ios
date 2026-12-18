/**
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */
import { useFocusEffect } from '@react-navigation/native';
import PropTypes from 'prop-types';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, NativeModules, Pressable, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-elements';

const ServerDiscovery = ({ disabled, onSelect }) => {
	const { t } = useTranslation();
	const [ servers, setServers ] = useState([]);
	const [ attempt, setAttempt ] = useState(0);
	const [ searching, setSearching ] = useState(true);
	const [ failed, setFailed ] = useState(false);

	useFocusEffect(useCallback(() => {
		let active = true;
		setSearching(true);
		setFailed(false);
		setServers([]);
		const search = async () => {
			try {
				const results = await NativeModules.JellyfinDiscovery.discover();
				if (active) setServers(results);
			} catch {
				if (active) setFailed(true);
			} finally {
				if (active) setSearching(false);
			}
		};
		search();
		return () => {
			active = false;
		};
	}, [ attempt ]));

	return (
		<View style={styles.list}>
			<View style={styles.header}>
				<Text style={styles.name}>{t('addServer.localServers')}</Text>
				{searching ? <ActivityIndicator /> : (
					<Button
						type='clear'
						title={t('addServer.refresh')}
						disabled={disabled}
						onPress={() => setAttempt(attempt + 1)}
					/>
				)}
			</View>
			{!searching && !servers.length && (
				<Text>{t(failed ? 'addServer.unavailable' : 'addServer.noneFound')}</Text>
			)}
			{servers.map(server => (
				<Pressable
					key={server.id}
					accessibilityRole='button'
					disabled={disabled}
					style={styles.server}
					onPress={() => onSelect(server.address)}
				>
					<Text style={styles.name}>{server.name}</Text>
					<Text>{server.address}</Text>
				</Pressable>
			))}
		</View>
	);
};

ServerDiscovery.propTypes = {
	disabled: PropTypes.bool.isRequired,
	onSelect: PropTypes.func.isRequired
};

const styles = StyleSheet.create({
	list: { paddingHorizontal: 12, marginBottom: 16 },
	header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48 },
	name: { fontSize: 16, fontWeight: 'bold' },
	server: { padding: 14, marginVertical: 4, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6 }
});

export default ServerDiscovery;
