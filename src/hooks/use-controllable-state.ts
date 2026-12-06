import { useCallback, useEffect, useRef, useState } from "react";

export interface ControllableStateOptions<T> {
    readOnly?: boolean;
}

export type ControllableStateDispatch<T> = (newValue: T | ((prevState: T) => T)) => void;

export function useControllableState<T>(
    controlledValue: T | undefined,
    defaultValue: T,
    onChange?: (newValue: T) => void,
    options?: ControllableStateOptions<T>,
): [T, ControllableStateDispatch<T>] {
    const [state, setState] = useState(defaultValue);
    const onChangeRef = useRef(onChange);
    const readOnly = !!options?.readOnly;

    const isControlled = controlledValue !== undefined;
    const value = isControlled ? controlledValue : state;

    const setValue = useCallback(
        (newValue: T | ((prev: T) => T)) => {
            if (readOnly) {
                return;
            }
            const newVal = typeof newValue === "function" ? (newValue as (prev: T) => T)(value) : newValue;
            if (!isControlled) {
                setState(newVal);
            }
            onChangeRef.current?.(newVal);
        },
        [isControlled, readOnly, value],
    );

    useEffect(() => {
        onChangeRef.current = onChange;
    }, [onChange]);

    return [value, setValue];
}
