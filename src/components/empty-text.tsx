import type { ComponentProps, FC, ReactNode } from "react";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty.js";
import { Spinner } from "@/components/ui/spinner.js";

interface EmptyTextProps extends Omit<ComponentProps<typeof Empty>, "title"> {
    title?: ReactNode;
    icon?: ReactNode;
    spinner?: boolean;
}

export const EmptyText: FC<EmptyTextProps> = ({ title, children, icon, spinner, ...props }) => {
    return (
        <Empty {...props}>
            <EmptyHeader>
                {spinner && (
                    <EmptyMedia>
                        <Spinner />
                    </EmptyMedia>
                )}
                {icon && <EmptyMedia variant="icon">{icon}</EmptyMedia>}
                {title && <EmptyTitle>{title}</EmptyTitle>}
                <EmptyDescription className="max-w-xs text-pretty">{children}</EmptyDescription>
            </EmptyHeader>
        </Empty>
    );
};
