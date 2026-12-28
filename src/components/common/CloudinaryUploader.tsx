import React, { useState, useRef } from "react";
import { UploadCloud, CheckCircle, X, Loader2, Image as ImageIcon, Video, FileText } from "lucide-react";
import { toast } from "sonner";
import { uploadToCloudinary, getOptimizedMediaUrl } from "@/lib/cloudinary";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface CloudinaryUploaderProps {
  value: string;
  onChange: (url: string) => void;
  folder?: string;
  accept?: "image" | "video" | "raw" | "all";
  label?: string;
  placeholder?: string;
}

export function CloudinaryUploader({
  value,
  onChange,
  folder = "ceewala_uploads",
  accept = "all",
  label = "Upload File",
  placeholder = "https://...",
}: CloudinaryUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const acceptMime =
    accept === "image"
      ? "image/*"
      : accept === "video"
      ? "video/*"
      : accept === "raw"
      ? "application/pdf,.pdf,.doc,.docx"
      : "image/*,video/*,application/pdf,.pdf";

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (accept === "image" && !file.type.startsWith("image/")) {
      toast.error("Please select a valid image file");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("File must be smaller than 10 MB");
      return;
    }

    setUploading(true);
    try {
      const isVideo = file.type.startsWith("video/");
      const isPdf = file.type === "application/pdf" || file.name.endsWith(".pdf");
      const resourceType = isVideo ? "video" : isPdf ? "raw" : "image";

      if (isPdf) {
        // PDFs go to Supabase Storage (Cloudinary free plan blocks PDF delivery).
        const { uploadPdfToStorage } = await import("@/lib/pdfUpload");
        onChange(await uploadPdfToStorage(file));
        toast.success(`Uploaded "${file.name}"`);
        return;
      }
      const res = await uploadToCloudinary(file, {
        folder,
        resourceType,
      });

      onChange(res.secure_url);
      toast.success(`Uploaded "${file.name}" to Cloudinary successfully!`);
    } catch (err: any) {
      console.error("Cloudinary Upload Error:", err);
      toast.error(err?.message || "Cloudinary upload failed. Check network or keys.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const optimizedPreviewUrl = getOptimizedMediaUrl(value, { width: 400, crop: "fill" });

  const isVideoUrl = value?.includes("/video/upload/") || value?.match(/\.(mp4|webm|mkv)$/i);
  const isPdfUrl = value?.match(/\.pdf$/i) || value?.includes("/raw/upload/");

  return (
    <div className="space-y-2 w-full">
      {label && <label className="text-xs font-medium text-muted-foreground">{label}</label>}

      {value ? (
        <div className="relative rounded-xl border border-border bg-muted/30 p-2 overflow-hidden flex flex-col gap-2">
          {/* Media Preview */}
          <div className="relative rounded-lg overflow-hidden bg-background max-h-48 flex items-center justify-center border border-border/50">
            {isVideoUrl ? (
              <video src={value} controls className="max-h-48 w-full object-contain rounded-lg" />
            ) : isPdfUrl ? (
              <div className="p-4 flex items-center gap-2 text-primary font-medium text-sm">
                <FileText className="h-6 w-6 text-red-500" />
                <span className="truncate max-w-xs">{value}</span>
              </div>
            ) : (
              <img
                src={optimizedPreviewUrl}
                alt="Preview"
                className="max-h-48 w-full object-cover rounded-lg"
              />
            )}

            <button
              type="button"
              onClick={() => onChange("")}
              className="absolute top-2 right-2 h-7 w-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-red-600 transition-colors shadow"
              title="Remove"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center justify-between text-[11px] text-emerald-600 font-medium px-1">
            <span className="flex items-center gap-1">
              <CheckCircle className="h-3.5 w-3.5 text-emerald-500" /> Cloudinary Media Active
            </span>
            <button
              type="button"
              onClick={() => setShowUrlInput(!showUrlInput)}
              className="text-muted-foreground underline hover:text-foreground"
            >
              Edit URL
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div
            onClick={() => !uploading && fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 bg-muted/20 hover:bg-muted/40 ${
              uploading ? "opacity-60 pointer-events-none" : "border-muted-foreground/30 hover:border-primary/50"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={acceptMime}
              onChange={handleFileChange}
              className="hidden"
            />
            {uploading ? (
              <div className="flex flex-col items-center gap-2 py-2 text-primary">
                <Loader2 className="h-8 w-8 animate-spin" />
                <span className="text-xs font-medium">Uploading to Cloudinary...</span>
              </div>
            ) : (
              <>
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                  {accept === "video" ? (
                    <Video className="h-5 w-5" />
                  ) : accept === "raw" ? (
                    <FileText className="h-5 w-5" />
                  ) : (
                    <UploadCloud className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-medium text-foreground">
                    Click to upload {accept === "video" ? "video" : accept === "raw" ? "document" : "image"}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Fast Cloudinary CDN Storage
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1">
            <button
              type="button"
              onClick={() => setShowUrlInput(!showUrlInput)}
              className="underline hover:text-foreground"
            >
              {showUrlInput ? "Hide URL input" : "Or enter external URL"}
            </button>
          </div>
        </div>
      )}

      {showUrlInput && (
        <div className="flex gap-2 mt-1">
          <Input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="text-xs h-8"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={() => setShowUrlInput(false)}
          >
            Set
          </Button>
        </div>
      )}
    </div>
  );
}


