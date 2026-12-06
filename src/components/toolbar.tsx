import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils.js";
import { type FC, type ComponentProps, type MouseEvent } from "react";
import { msz, sz } from "@/lib/variants.util.js";
import { Render, type RenderProps } from "./render.js";

const toolbarVariants = cva("flex min-w-0", {
    variants: {
        direction: {
            row: "flex-row",
            row_reverse: "flex-row-reverse",
            col: "flex-col",
            col_reverse: "flex-col-reverse",
        },
        gap: sz("gap"),
        rowGap: sz("row-gap"),
        colGap: sz("column-gap"),
        p: sz("p"),
        px: sz("px"),
        py: sz("py"),
        pt: sz("pt"),
        pr: sz("pr"),
        pb: sz("pb"),
        pl: sz("pl"),
        alignItems: {
            auto: "",
            start: "items-start",
            center: "items-center",
            end: "items-end",
            stretch: "items-stretch",
            baseline: "items-baseline",
        },
        justifyContent: {
            start: "justify-start",
            center: "justify-center",
            end: "justify-end",
            between: "justify-between",
            around: "justify-around",
        },
        grow: { true: "grow", false: "" },
        noShrink: { true: "shrink-0", false: "" },
        wrap: {
            none: "flex-nowrap",
            normal: "flex-wrap",
            reverse: "flex-wrap-reverse",
        },
        scroll: { true: "overflow-auto", false: "" },
        scrollY: { true: "overflow-y-auto", false: "" },
        scrollX: { true: "overflow-x-auto", false: "" },
        m: msz("m"),
        mx: msz("mx"),
        my: msz("my"),
        mt: msz("mt"),
        mr: msz("mr"),
        mb: msz("mb"),
        ml: msz("ml"),
        mlAuto: { true: "ml-auto", false: "" },
    },
    defaultVariants: {
        gap: "md",
        alignItems: "center",
    },
});

export interface ToolbarProps
    extends ComponentProps<"div">, VariantProps<typeof toolbarVariants>, RenderProps {
    stopEventPropagation?: boolean;
}

/**
 * ### Props
 * - `stopEventPropagation`
 */
export const Toolbar: FC<ToolbarProps> = ({
    direction,
    gap,
    rowGap,
    colGap,
    p,
    px,
    py,
    pt,
    pr,
    pb,
    pl,
    alignItems,
    justifyContent,
    grow,
    noShrink,
    wrap,
    scroll,
    scrollY,
    scrollX,
    m,
    mx,
    my,
    mt,
    mr,
    mb,
    ml,
    mlAuto,
    stopEventPropagation,
    onClick,
    className,
    children,
    ref,
    render,
    ...props
}) => {
    return (
        <Render render={render}>
            <div
                className={cn(
                    toolbarVariants({
                        direction,
                        gap,
                        rowGap,
                        colGap,
                        p,
                        px,
                        py,
                        pt,
                        pr,
                        pb,
                        pl,
                        alignItems,
                        justifyContent,
                        grow,
                        noShrink,
                        wrap,
                        scroll,
                        scrollY,
                        scrollX,
                        m,
                        mx,
                        my,
                        mt,
                        mr,
                        mb,
                        ml,
                        mlAuto,
                    }),
                    className,
                )}
                ref={ref}
                onClick={
                    stopEventPropagation
                        ? (e: MouseEvent<any>) => {
                              e.stopPropagation();
                              onClick?.(e);
                          }
                        : onClick
                }
                {...props}
            >
                {children}
            </div>
        </Render>
    );
};

interface ToolbarSeparatorProps extends ComponentProps<"div"> {}

export const ToolbarSeparator: FC<ToolbarSeparatorProps> = ({ className, ...props }) => {
    return (
        <div
            className={cn("my-1 mx-0.5 shrink-0 self-stretch border-l border-border", className)}
            {...props}
        />
    );
};
