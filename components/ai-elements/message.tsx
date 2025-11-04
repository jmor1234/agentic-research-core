// components/ai-elements/message.tsx

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import type { UIMessage } from "ai";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps, HTMLAttributes } from "react";
import { MessageCopyButton } from "./message-copy";
import { MessageEditButton } from "./message-edit";
import { MessagePdfButton } from "./message-pdf-button";

export type MessageProps = HTMLAttributes<HTMLDivElement> & {
  from: UIMessage["role"];
};

export const Message = ({ className, from, ...props }: MessageProps) => (
  <div
    className={cn(
      "group flex w-full items-end justify-end gap-2",
      // User messages: Keep standard padding
      from === "user" ? "is-user py-4" : "is-assistant flex-row-reverse justify-end py-6",
      className
    )}
    {...props}
  />
);

const messageContentVariants = cva(
  "flex flex-col gap-2 overflow-hidden text-[15px] leading-relaxed",
  {
    variants: {
      variant: {
        contained: [
          // User messages: Keep bubble styling
          "group-[.is-user]:px-4 group-[.is-user]:py-2 group-[.is-user]:rounded-2xl",
          "group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground",
          // Assistant messages: No background, document-style
          "group-[.is-assistant]:bg-transparent group-[.is-assistant]:text-foreground group-[.is-assistant]:pl-6 group-[.is-assistant]:pr-0 group-[.is-assistant]:py-0",
        ],
        flat: [
          "group-[.is-user]:bg-secondary group-[.is-user]:px-4 group-[.is-user]:py-2 group-[.is-user]:text-foreground group-[.is-user]:rounded-2xl",
          "group-[.is-assistant]:bg-transparent group-[.is-assistant]:text-foreground group-[.is-assistant]:px-0 group-[.is-assistant]:py-0",
        ],
      },
    },
    defaultVariants: {
      variant: "contained",
    },
  }
);

export type MessageContentProps = HTMLAttributes<HTMLDivElement> &
  VariantProps<typeof messageContentVariants> & {
  message?: UIMessage;
  onEdit?: () => void;
};

export const MessageContent = ({
  children,
  className,
  variant,
  message,
  onEdit,
  ...props
}: MessageContentProps) => {
  const isMobile = useIsMobile();

  return (
    <div className="relative flex flex-col">
      <div
        className={cn(messageContentVariants({ variant, className }))}
        {...props}
      >
        {children}
      </div>
      {message && (
        <div
          className={cn(
            "mt-1 flex items-center gap-1 transition-opacity duration-200 ease-in-out",
            // On mobile: always visible with proper touch targets
            // On desktop: hidden by default, visible on group hover
            isMobile 
              ? "opacity-100" 
              : "opacity-0 group-hover:opacity-100"
          )}
        >
          {onEdit && (
            <MessageEditButton 
              message={message} 
              onEdit={onEdit}
              className={isMobile ? "min-h-[44px] min-w-[44px] p-2" : undefined}
            />
          )}
          <MessageCopyButton 
            message={message}
            className={isMobile ? "min-h-[44px] min-w-[44px] p-2" : undefined}
          />
          {/* Only show PDF button for assistant messages */}
          {message.role === 'assistant' && (
            <MessagePdfButton 
              message={message}
              className={isMobile ? "min-h-[44px] min-w-[44px] p-2" : undefined}
            />
          )}
        </div>
      )}
    </div>
  );
};

export type MessageAvatarProps = ComponentProps<typeof Avatar> & {
  src: string;
  name?: string;
};

export const MessageAvatar = ({
  src,
  name,
  className,
  ...props
}: MessageAvatarProps) => (
  <Avatar className={cn("size-8 ring-1 ring-border", className)} {...props}>
    <AvatarImage alt="" className="mt-0 mb-0" src={src} />
    <AvatarFallback>{name?.slice(0, 2) || "ME"}</AvatarFallback>
  </Avatar>
);
