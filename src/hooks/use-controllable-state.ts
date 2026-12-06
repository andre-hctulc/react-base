import { useCallback, useEffect, useRef, useState } from "react";

export interface ControllableStateOptions<T> {
    readOnly?: boolean;
}

export function useControllableState<T>(
    controlledValue: T | undefined,
    defaultValue: T,
    onChange?: (newValue: T) => void,
    options?: ControllableStateOptions<T>,
): [T, (newValue: T) => void] {
    const [state, setState] = useState(defaultValue);
    const onChangeRef = useRef(onChange);
    const readOnly = !!options?.readOnly;

    const isControlled = controlledValue !== undefined;
    const value = isControlled ? controlledValue : state;

    const setValue = useCallback(
        (newValue: T) => {
            if (readOnly) {
                return;
            }
            if (!isControlled) {
                setState(newValue);
            }
            onChangeRef.current?.(newValue);
        },
        [isControlled, readOnly],
    );

    useEffect(() => {
        onChangeRef.current = onChange;
    }, [onChange]);

    return [value, setValue];
}
