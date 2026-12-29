/** @module @category API */
import type { Session } from '@openmrs/esm-api';
import { getSessionStore, type SessionStore } from '@openmrs/esm-api';
import { useEffect, useState } from 'react';

let promise: undefined | Promise<void>;

/**
 * What the components without a session wait for. Once there is one the promise is discarded: React renders
 * again at once whoever throws a promise that has already been resolved, so using it a second time, when the
 * session has been lost in between, would render the component without end.
 */
function waitForSession() {
  promise ??= new Promise<void>((resolve) => {
    const unsubscribe = getSessionStore().subscribe(({ loaded }: SessionStore) => {
      if (loaded) {
        unsubscribe();
        promise = undefined;
        resolve();
      }
    });
  });
  return promise;
}

/**
 * Gets the current user session information. Returns an object with
 * property `authenticated` == `false` if the user is not logged in.
 *
 * Uses Suspense. This hook will always either return a Session object
 * or throw for Suspense. It will never return `null`/`undefined`.
 *
 * @returns Current user session information
 */
export function useSession(): Session {
  // We have two separate variables for the session.
  //
  // `session` is a temporary variable, which starts as `null` every time this
  // hook is executed. It is important that we can set and return this
  // variable synchronously, because every time we `throw` for Suspense, this
  // hook will unmount and a new instance will be created, destroying whatever
  // state existed. Thus, if this hook were to try to always set and return
  // `stateSession`, it would cause an infinite loop:
  //   1. instance A mounts
  //   2. instance A receives value, calls `setStateSession`
  //   3. instance A throws
  //   4. instance A unmounts
  //   5. instance B mounts
  //   ...
  // What would happen if we moved `session` to the module scope, so that it
  // could be re-used across instances of this hook? Then we would have no way
  // to tell whether the session was fresh.
  //
  // `stateSession` is React state, which is needed to update components using
  // this hook when the session changes.
  const [stateSession, setStateSession] = useState<Session | null>(null);
  let session: Session | null = null;

  if (!stateSession) {
    // `getSessionStore()` asks the server for the session when there is none, and
    // tries again when the server does not answer.
    const currentState = getSessionStore().getState();
    if (!currentState.loaded) {
      throw waitForSession();
    }
    if (!currentState.session) {
      throw Error('Session loaded with no session data.');
    }
    session = currentState.session;
    setStateSession(session);
  }

  // Once this hook is established (no longer throwing and getting re-created)
  // we need to set up a subscription that will update its value the good
  // old-fashioned React way.
  useEffect(
    () =>
      getSessionStore().subscribe(({ loaded, session: newSession }: SessionStore) => {
        if (loaded) {
          if (!newSession) {
            throw Error('Session loaded with no session data.');
          }
          setStateSession(newSession);
        }
      }),
    [],
  );

  const result = stateSession || session;
  if (!result) {
    throw Error('useSession is in an invalid state.');
  }
  return result;
}

/**
 * For testing.
 */
export function __cleanup() {
  promise = undefined;
}
