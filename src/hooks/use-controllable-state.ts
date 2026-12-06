import { useState } from "react";

export function useControllableState<T>(
    controlledValue: T | undefined,
    defaultValue: T,
    onChange?: (newValue: T) => void,
): [T, (newValue: T) => void] {
    const [state, setState] = useState(defaultValue);
    const isControlled = controlledValue !== undefined;
    const value = isControlled ? controlledValue : state;
    const setValue = (newValue: T) => {
        if (!isControlled) {
            setState(newValue);
        }
        if (onChange) {
            onChange(newValue);
        }
    };
    return [value, setValue];
}
