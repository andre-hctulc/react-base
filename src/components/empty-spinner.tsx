import type { ComponentProps, FC } from "react";
import { Empty } from "@/components/ui/empty.js";
import { Spinner } from "@/components/ui/spinner.js";
import { cn } from "@/lib/utils";

interface EmptySpinnerProps extends Omit<ComponentProps<typeof Empty>, "title"> {
    spinnerProps?: ComponentProps<typeof Spinner>;
    spinnerClassName?: string;
}

export const EmptySpinner: FC<EmptySpinnerProps> = ({
    children,
    spinnerProps,
    spinnerClassName,
    ...props
}) => {
    return (
        <Empty {...props}>
            <Spinner {...spinnerProps} className={cn("size-6", spinnerClassName, spinnerProps?.className)} />
            {children}
        </Empty>
    );
};
