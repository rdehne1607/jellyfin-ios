/**
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { NavigationContainer } from '@react-navigation/native';
import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { NativeModules } from 'react-native';

import '../../i18n';
import { parseUrl, validateServer } from '../../utils/ServerValidator';
import AddServerScreen from '../AddServerScreen';

jest.mock('../../utils/ServerValidator');
const discover = jest.fn();

describe('AddServerScreen', () => {
	beforeEach(() => {
		NativeModules.JellyfinDiscovery = { discover };
		discover.mockReset();
	});

	afterEach(() => {
		delete NativeModules.JellyfinDiscovery;
	});

	it('keeps manual entry available after denial and validates a chosen server after retry', async () => {
		const address = 'https://media.local:8920/jellyfin';
		discover.mockRejectedValueOnce(new Error('denied'))
			.mockResolvedValueOnce([{ id: '1', name: 'Cinema', address }]);
		parseUrl.mockReturnValue(address);
		validateServer.mockResolvedValue({ isValid: false });
		const { findByText, getByTestId, getByText } = render(
			<NavigationContainer>
				<AddServerScreen />
			</NavigationContainer>
		);
		await findByText(/Discovery unavailable/);
		fireEvent.changeText(getByTestId('server-input'), 'manual');
		fireEvent.press(getByText('Refresh'));
		await findByText(address);
		expect(getByTestId('server-input').props.value).toBe('manual');
		expect(validateServer).not.toHaveBeenCalled();
		await act(async () => {
			fireEvent.press(getByText('Cinema'));
		});
		expect(validateServer).toHaveBeenCalledWith({ url: address });
		expect(getByTestId('server-input').props.value).toBe(address);
	});

	it('should render correctly', () => {
		discover.mockReturnValue(new Promise(() => { /* pending discovery */ }));
		const { toJSON, unmount } = render(
			<NavigationContainer>
				<AddServerScreen />
			</NavigationContainer>
		);

		expect(toJSON()).toMatchSnapshot();
		act(unmount);
	});
});
