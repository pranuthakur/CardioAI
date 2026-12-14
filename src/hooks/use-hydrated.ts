"use client";

import * as React from "react";

const subscribe = () => () => {};
const getServerSnapshot = () => false;
const getClientSnapshot = () => true;

/** Returns true after the component has mounted on the client (hydration-safe). */
export function useHydrated() {
  return React.useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
