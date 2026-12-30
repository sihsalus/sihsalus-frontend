/** @module @category UI */
import { ActionableNotification, FeatureFlags } from '@carbon/react';
import React from 'react';

type PoliteNotificationProps = React.ComponentProps<typeof ActionableNotification>;

/**
 * Carbon's notice with a button, without taking the keyboard.
 *
 * As an `alertdialog`, its default role, it takes the focus when it appears and takes it back each time the person
 * presses another field, so nothing can be typed while it is on screen. The flag leaves out two hidden links
 * ("Focus sentinel") that only serve to keep the focus inside.
 */
export const PoliteNotification: React.FC<PoliteNotificationProps> = (props) => (
  <FeatureFlags enableFocusWrapWithoutSentinels>
    <ActionableNotification role={props.kind === 'error' ? 'alert' : 'status'} {...props} />
  </FeatureFlags>
);
