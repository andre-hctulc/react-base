import type { ComponentProps, FC, ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.js";

interface WithTooltipProps extends Omit<ComponentProps<typeof Tooltip>, "children"> {
    tooltip: ReactNode;
    children: Exclude<ComponentProps<typeof TooltipTrigger>["render"], undefined>;
    delay?: number;
    closeDelay?: number;
    disabled?: boolean;
}

export const WithTooltip: FC<WithTooltipProps> = ({
    tooltip,
    children,
    delay,
    closeDelay,
    disabled,
    ...tooltipProps
}) => {
    return (
        <Tooltip {...tooltipProps}>
            <TooltipTrigger delay={delay} closeDelay={closeDelay} disabled={disabled} render={children} />
            <TooltipContent>{tooltip}</TooltipContent>
        </Tooltip>
    );
};
