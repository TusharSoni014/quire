"use client";

import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { ImageOffIcon, Loader2Icon } from "lucide-react";
import { useState } from "react";

import { ImageFiles } from "@/lib/editor/add-images";
import { ImageNode, sharedTextExtensions } from "@/lib/editor/schema";
import { imageUrl } from "@/lib/image-rules";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/stores/editor-store";
import { useLiveStore } from "@/stores/live-store";

/** The document's own extensions, plus what only a live editor needs for pictures. */
export function editorExtensions(documentId: string, canAddImages: boolean) {
  return [
    ...sharedTextExtensions,
    ImageNode.extend({ addNodeView: () => ReactNodeViewRenderer(ImageView) }).configure({ documentId }),
    ImageFiles.configure({ documentId, isEnabled: canAddImages }),
  ];
}

function ImageView({ node, selected, extension }: NodeViewProps) {
  const { imageId, alt, width, height } = node.attrs as {
    imageId: string;
    alt: string;
    width: number | null;
    height: number | null;
  };
  const local = useEditorStore((state) => state.images[imageId]);
  // Someone else's picture can be in the text before its file has arrived.
  const arrivals = useEditorStore((state) => state.arrivals[imageId] ?? 0);
  const isShared = useLiveStore((state) => state.people.length > 0);
  // The file this page holds is shown until the page closes, so a picture never
  // blinks when its upload finishes.
  const source =
    local === undefined
      ? imageUrl(extension.options.documentId, imageId) + (arrivals > 0 ? `?arrival=${arrivals}` : "")
      : local.status === "preparing"
        ? null
        : local.url;
  const [brokenSource, setBrokenSource] = useState<string | null>(null);
  const isMissing = source !== null && source === brokenSource;
  const ratio = width && height ? { aspectRatio: `${width} / ${height}` } : undefined;

  return (
    <NodeViewWrapper
      as="figure"
      data-drag-handle=""
      className={cn("quire-image", selected && "is-selected")}
      style={{ maxWidth: width ?? undefined }}
    >
      {source && !isMissing ? (
        // eslint-disable-next-line @next/next/no-img-element -- private file, and often a local one
        <img
          src={source}
          alt={alt}
          width={width ?? undefined}
          height={height ?? undefined}
          style={ratio}
          draggable={false}
          onError={() => setBrokenSource(source)}
        />
      ) : (
        <div className="quire-image-empty" style={ratio}>
          {isMissing ? <ImageOffIcon /> : <Loader2Icon className="animate-spin" />}
          {!isMissing ? "Getting this image…" : isShared ? "This image isn't here yet" : "This image can't be shown"}
        </div>
      )}

      {local?.status === "uploading" ? (
        <div className="quire-image-status" role="status">
          <Loader2Icon className="animate-spin" />
          {local.progress < 100 ? `Uploading ${local.progress}%` : "Finishing…"}
          <span className="quire-image-progress" style={{ transform: `scaleX(${local.progress / 100})` }} />
        </div>
      ) : null}
      {local?.status === "failed" ? (
        <div className="quire-image-status is-failed" role="status">
          <ImageOffIcon /> Not uploaded. Save again to retry.
        </div>
      ) : null}
    </NodeViewWrapper>
  );
}
