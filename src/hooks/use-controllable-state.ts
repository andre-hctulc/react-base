import { useCallback, useEffect, useRef, useState } from "react";

export function useControllableState<T>(
    controlledValue: T | undefined,
    defaultValue: T,
    onChange?: (newValue: T) => void,
): [T, (newValue: T) => void] {
    const [state, setState] = useState(defaultValue);
    const onChangeRef = useRef(onChange);
    
    const isControlled = controlledValue !== undefined;
    const value = isControlled ? controlledValue : state;

    const setValue = useCallback(
        (newValue: T) => {
            if (!isControlled) {
                setState(newValue);
            }
            onChangeRef.current?.(newValue);
        },
        [isControlled],
    );

    useEffect(() => {
        onChangeRef.current = onChange;
    }, [onChange]);

    return [value, setValue];
}
