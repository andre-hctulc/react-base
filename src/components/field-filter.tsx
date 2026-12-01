"use client";

import { Button } from "@/components/ui/button.js";
import {
    Field,
    FieldContent,
    FieldDescription,
    FieldError,
    FieldGroup,
    FieldLabel,
    FieldLegend,
    FieldSet,
} from "@/components/ui/field.js";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.js";
import {
    useEffect,
    useId,
    useState,
    type ChangeEvent,
    type ComponentProps,
    type FC,
    type FormEvent,
    type SubmitEvent,
} from "react";
import { Input } from "@/components/ui/input.js";
import { Textarea } from "@/components/ui/textarea.js";

export interface FieldFilterFormData {
    equals?: string;
    gt?: string;
    lt?: string;
    gte?: string;
    lte?: string;
    startsWith?: string;
    endsWith?: string;
    regex?: string;
    includes?: string;
}

export type FieldFilterValueType =
    | "infer"
    | "string"
    | "int"
    | "float"
    | "date"
    | "boolean"
    | "object"
    | "string-list"
    | "float-list"
    | "int-list"
    | "date-list"
    | "boolean-list"
    | "object-list"
    | "array";

export function compileFieldFilterRegex(value: string): RegExp | SyntaxError {
    try {
        return new RegExp(value, "i");
    } catch (error) {
        if (error instanceof SyntaxError) return error;
        throw error;
    }
}

function normalizeType(type: FieldFilterValueType, value: unknown): FieldFilterValueType {
    if (type !== "infer") {
        return type;
    }

    if (Array.isArray(value)) {
        if (value.every((v) => typeof v === "string")) {
            return "string-list";
        }
        if (value.every((v) => typeof v === "number")) {
            return "float-list";
        }
        if (value.every((v) => typeof v === "bigint")) {
            return "int-list";
        }
        if (value.every((v) => v instanceof Date)) {
            return "date-list";
        }
        if (value.every((v) => typeof v === "boolean")) {
            return "boolean-list";
        }
        if (value.every((v) => typeof v === "object")) {
            return "object-list";
        }
        return "array";
    }

    const t = typeof value;
    if (t === "symbol" || t === "object" || t === "undefined") {
        return "string";
    }
    if (t === "function") {
        return "string";
    }
    if (t === "bigint" || t === "number") {
        return "float";
    }
    return t;
}

function getInputComponent(
    type: FieldFilterValueType,
    long?: boolean,
): [component: FC<any>, inputType?: string] {
    const t = normalizeType(type, undefined);
    if (t === "object" || t.endsWith("-list") || t === "array") {
        return [Textarea];
    }
    if (t === "string") {
        if (long) {
            return [Textarea];
        }
        return [Input, "text"];
    }
    if (t === "int" || t === "float") {
        return [Input, "number"];
    }
    if (t === "date") {
        return [Input, "date"];
    }
    return [Input, "text"];
}

interface RenderConditions {
    isIn?: FieldFilterValueType[];
    isNotIn?: FieldFilterValueType[];
    isList?: boolean;
    isNotList?: boolean;
}

function shouldRender(type: FieldFilterValueType, conditions: RenderConditions): boolean {
    if (conditions.isIn && !conditions.isIn.includes(type)) {
        return false;
    }
    if (conditions.isNotIn && conditions.isNotIn.includes(type)) {
        return false;
    }
    if (conditions.isList && !type.endsWith("-list") && type !== "array") {
        return false;
    }
    if (conditions.isNotList && (type.endsWith("-list") || type === "array")) {
        return false;
    }
    return true;
}

interface FieldFilterProps extends ComponentProps<typeof Popover> {
    label: string;
    type: FieldFilterValueType;
    value?: unknown;
    placeholder?: string;
    showTypeSelector?: boolean;
    onFilterChange?: (fieldFilter: FieldFilterFormData) => void;
    onTypeChange?: (nextType: string) => void;
    onValueChange?: (nextValue: string, field: keyof FieldFilterFormData) => void;
    /** When set, display value in the selected condition and keep the inputs controlled. */
    filterField?: keyof FieldFilterFormData;
    /** Render text areas instead of input */
    long?: boolean;
    className?: string;
}

export const FieldFilter: FC<FieldFilterProps> = ({
    label,
    type,
    value,
    placeholder,
    showTypeSelector,
    onFilterChange,
    onTypeChange,
    onValueChange,
    filterField,
    className,
    long,
    ...props
}) => {
    const formId = useId();
    const [regexDraft, setRegexDraft] = useState<string | null>(null);
    const t = normalizeType(type, value);
    const [Inp, inputType] = getInputComponent(t, long);
    const inpProps = { ...(inputType ? { type: inputType } : {}) };

    const inputPlaceholder = placeholder ?? (showTypeSelector ? "Value" : "Filter");
    const regexValue = regexDraft ?? (filterField === "regex" ? String(value ?? "") : "");
    const regexError = Boolean(regexValue) && compileFieldFilterRegex(regexValue) instanceof SyntaxError;

    useEffect(() => {
        setRegexDraft(null);
    }, [value, filterField]);

    // Controlled textareas need a local input handler; the form applies valid changes.
    function handleInput(event: FormEvent<HTMLInputElement | HTMLTextAreaElement>) {
        const { name, value: nextValue } = event.currentTarget;
        setRegexDraft(
            name === "regex" && nextValue && compileFieldFilterRegex(nextValue) instanceof SyntaxError
                ? nextValue
                : null,
        );
    }

    function handleChange(event: ChangeEvent<HTMLFormElement>) {
        const target = event.target;
        if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;

        const { name, value: nextValue } = target;
        switch (name) {
            case "equals":
            case "gt":
            case "lt":
            case "gte":
            case "lte":
            case "startsWith":
            case "endsWith":
            case "regex":
            case "includes":
                if (name === "regex" && nextValue && compileFieldFilterRegex(nextValue) instanceof SyntaxError) {
                    return;
                }
                onValueChange?.(nextValue, name);
                break;
            default:
                console.error("FieldFilter received an unexpected field change:", name);
        }
    }

    function handleSubmit(ev: SubmitEvent<HTMLFormElement>) {
        ev.preventDefault();
        if (regexError) return;

        const data = new FormData(ev.currentTarget);
        const filterData: FieldFilterFormData = {};
        for (const [key, value] of data.entries()) {
            (filterData as any)[key] = value;
        }

        onFilterChange?.(filterData);
    }

    const renderFieldCondition = (
        fieldName: keyof FieldFilterFormData,
        label: string,
        conditions: RenderConditions,
    ) => {
        if (!shouldRender(t, conditions)) {
            return null;
        }

        const isRegex = fieldName === "regex";
        const isInvalid = isRegex && Boolean(regexError);

        return (
            <Field key={fieldName} orientation="horizontal">
                <FieldLabel htmlFor={`${formId}-${fieldName}`} className="w-32 shrink-0">
                    {label}
                </FieldLabel>
                <FieldContent className="min-w-0 flex-1">
                    <Inp
                        id={`${formId}-${fieldName}`}
                        name={String(fieldName)}
                        placeholder={inputPlaceholder}
                        className="w-full"
                        {...(filterField
                            ? {
                                  value: isRegex && regexDraft !== null
                                      ? regexDraft
                                      : fieldName === filterField ? String(value ?? "") : "",
                              }
                            : {})}
                        aria-invalid={isInvalid || undefined}
                        aria-describedby={isInvalid ? `${formId}-regex-error` : undefined}
                        onInput={handleInput}
                        {...inpProps}
                    />
                    {isInvalid && (
                        <FieldError id={`${formId}-regex-error`}>Enter a valid regular expression.</FieldError>
                    )}
                </FieldContent>
            </Field>
        );
    };

    return (
        <Popover {...props}>
            <PopoverTrigger render={<Button type="button" variant="outline" size="sm" />}>
                {label}
            </PopoverTrigger>
            <PopoverContent className="w-105 p-4" align="center" sideOffset={8}>
                <form onChange={handleChange} onSubmit={handleSubmit}>
                    <FieldSet>
                        <FieldLegend>{label ?? "Filter"}</FieldLegend>
                        <FieldDescription>Set the matching rule and value for this column.</FieldDescription>
                        <FieldGroup>
                            {renderFieldCondition("equals", "Equals", {
                                isIn: ["string", "float", "int", "date", "boolean"],
                            })}
                            {renderFieldCondition("gt", "Greater than", {
                                isIn: ["float", "int", "date"],
                            })}
                            {renderFieldCondition("lt", "Less than", {
                                isIn: ["float", "int", "date"],
                            })}
                            {renderFieldCondition("gte", "Greater than or equal", {
                                isIn: ["float", "int", "date"],
                            })}
                            {renderFieldCondition("lte", "Less than or equal", {
                                isIn: ["float", "int", "date"],
                            })}
                            {renderFieldCondition("startsWith", "Starts with", {
                                isIn: ["string"],
                            })}
                            {renderFieldCondition("endsWith", "Ends with", {
                                isIn: ["string"],
                            })}
                            {renderFieldCondition("includes", "Includes", {
                                isIn: ["string"],
                            })}
                            {renderFieldCondition("regex", "Matches regex", {
                                isIn: ["string"],
                            })}
                        </FieldGroup>
                    </FieldSet>
                </form>
            </PopoverContent>
        </Popover>
    );
};
