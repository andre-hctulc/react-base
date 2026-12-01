"use client";

import { createFieldUtilSet, type FieldSetParams } from "@dre44/form-data-parser";
import {
    cloneElement,
    createContext,
    isValidElement,
    useContext,
    type ComponentProps,
    type FC,
    type ReactNode,
} from "react";
import { FieldTemplate, type FieldParams } from "./field-template.js";

type FormUtil = ReturnType<typeof createFieldUtilSet>;

export type FormOptions = Omit<FieldSetParams, "fieldName" | "formValues" | "defaultFormValues"> & {
    plain?: boolean;
    readOnly?: boolean;
    disabled?: boolean;
};

export interface FormContext<V extends object = Record<string, unknown>> extends FormUtil {
    defaultFormValues: V | undefined;
    formValues: V | undefined;
    options: FormOptions;
}

const FormContextValue = createContext<FormContext | undefined>(undefined);

export function useFormContext() {
    const context = useContext(FormContextValue);
    if (!context) {
        throw new Error("useFormContext must be used within a FormContextProvider");
    }
    return context;
}

type ContextInput<V extends object = Record<string, unknown>> = Partial<
    Pick<FormContext<V>, "defaultFormValues" | "formValues">
>;

interface FormContextProviderProps<V extends object = Record<string, unknown>> extends ContextInput<V> {
    children?: ReactNode;
    options?: FormOptions;
}

export function FormContextProvider<V extends object = Record<string, unknown>>({
    children,
    options,
    formValues,
    defaultFormValues,
}: FormContextProviderProps<V>) {
    const util = createFieldUtilSet({ ...options, defaultFormValues, formValues });
    const context: FormContext<any> = {
        ...util,
        formValues,
        defaultFormValues,
        options: options ?? {},
    };
    return <FormContextValue.Provider value={context}>{children}</FormContextValue.Provider>;
}
export interface FieldInfo {
    params: FieldParams;
    isIncluded: boolean;
}

export function useField(fieldName?: string): FieldInfo {
    const { getFieldDefaultValue, getFieldName, getFieldValue, isFieldIncluded, getFieldError, options } =
        useFormContext();
    return {
        params: {
            name: getFieldName(fieldName),
            value: getFieldValue(fieldName),
            defaultValue: getFieldDefaultValue(fieldName),
            readOnly: Boolean(options?.readOnly),
            disabled: Boolean(options?.disabled),
            error: getFieldError(fieldName),
        },
        isIncluded: isFieldIncluded(fieldName),
    };
}

type FieldTemplateCtxProps = ComponentProps<typeof FieldTemplate<false>> & {};

/** Resolves params.name through the context prefix, including injected child input names. */
export const FieldTemplateCtx: FC<FieldTemplateCtxProps> = ({ params, children, ...props }) => {
    const { options } = useFormContext();
    const { params: ctxParams, isIncluded } = useField(params.name);

    if (!isIncluded) {
        return null;
    }

    const mergedParams = { ...ctxParams };
    for (const [pName, pValue] of Object.entries(params)) {
        if (pName !== "name" && pValue !== undefined) {
            mergedParams[pName as keyof FieldParams] = pValue;
        }
    }

    if (options.plain) {
        delete mergedParams.description;
    }

    return (
        <FieldTemplate {...props} params={mergedParams}>
            {isValidElement(children) ? cloneElement(children, { name: mergedParams.name }) : children}
        </FieldTemplate>
    );
};
