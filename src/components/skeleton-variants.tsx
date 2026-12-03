import type { ComponentProps, FC } from "react";
import { Skeleton } from "@/components/ui/skeleton.js";
import type { Button } from "@/components/ui/button.js";
import { cva, type VariantProps } from "class-variance-authority";

const buttonSkeletonVariants = cva("", {
    variants: {
        size: {
            default: "h-8 rounded-lg text-sm",
            xs: "h-6 rounded-[min(var(--radius-md),10px)] text-xs",
            sm: "h-7 rounded-[min(var(--radius-md),12px)] text-[0.8rem]",
            lg: "h-9 rounded-lg text-sm",
            icon: "size-8 rounded-lg",
            "icon-xs": "size-6 rounded-[min(var(--radius-md),10px)]",
            "icon-sm": "size-7 rounded-[min(var(--radius-md),12px)]",
            "icon-lg": "size-9 rounded-lg",
        } satisfies Record<string & ComponentProps<typeof Button>["size"], string>,
    },
    defaultVariants: {
        size: "default",
    },
});

interface ButtonSkeleton
    extends ComponentProps<typeof Skeleton>, VariantProps<typeof buttonSkeletonVariants> {}

export const ButtonSkeleton: FC<ButtonSkeleton> = ({ className, size, ...props }) => {
    return <Skeleton className={buttonSkeletonVariants({ size, className })} {...props} />;
};

const textSkeletonVariants = cva("", {
    variants: {
        size: {
            xs: "h-3 text-xs",
            sm: "h-3.5 text-sm",
            md: "h-4 text-base",
            lg: "h-5 text-lg",
            xl: "h-6 text-xl",
            base: "h-4 text-base",
        },
    },
    defaultVariants: {
        size: "base",
    },
});

interface TextSkeleton extends ComponentProps<typeof Skeleton>, VariantProps<typeof textSkeletonVariants> {}

export const TextSkeleton: FC<TextSkeleton> = ({ className, size, ...props }) => {
    return <Skeleton className={textSkeletonVariants({ size, className })} {...props} />;
};
