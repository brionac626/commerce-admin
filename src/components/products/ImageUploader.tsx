import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ImagePlus, Trash2, UploadCloud } from 'lucide-react';
import { api } from '@/api/client';
import { extractProblemMessage } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 10 * 1024 * 1024;

interface ImageUploaderProps {
  value: string[];
  onChange: (nextUrls: string[]) => void;
}

export function ImageUploader({ value, onChange }: ImageUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { notify } = useToast();
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);

  async function uploadFiles(files: FileList | File[]) {
    const list = Array.from(files);
    if (list.length === 0) return;

    setUploading(true);
    const uploaded: string[] = [];

    try {
      for (const file of list) {
        if (!ALLOWED_TYPES.has(file.type)) {
          notify(`略過不支援的格式：${file.name}（僅支援 JPEG / PNG / WebP）`, 'err');
          continue;
        }
        if (file.size < 1 || file.size > MAX_BYTES) {
          notify(`檔案過大或為空：${file.name}（上限 10 MB）`, 'err');
          continue;
        }

        const { data: presign, error: presignErr } = await api.POST('/api/v1/admin/media/presign', {
          body: {
            filename: file.name,
            contentType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
            byteSize: file.size,
          },
        });
        if (presignErr || !presign) {
          throw new Error(extractProblemMessage(presignErr, `簽發上傳網址失敗：${file.name}`));
        }

        const putResp = await fetch(presign.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': file.type },
          body: file,
        });
        if (!putResp.ok) {
          throw new Error(`上傳至 MinIO 失敗（HTTP ${putResp.status}）：${file.name}`);
        }

        uploaded.push(presign.publicUrl);
      }

      if (uploaded.length > 0) {
        onChange([...value, ...uploaded]);
        notify(`已成功上傳 ${uploaded.length} 張商品圖片`, 'ok');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : '圖片上傳失敗', 'err');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function moveImage(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= value.length) return;
    const copy = [...value];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onChange(copy);
  }

  function removeImage(index: number) {
    onChange(value.filter((_, idx) => idx !== index));
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void uploadFiles(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors ${
          dragging
            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
            : 'border-[var(--border)] bg-[var(--surface-alt)]'
        }`}
      >
        <UploadCloud className="h-7 w-7 text-[var(--accent)]" aria-hidden="true" />
        <p className="m-0 text-sm font-medium text-[var(--text)]">
          拖曳圖片到此處，或選擇檔案直傳 MinIO 物件儲存
        </p>
        <p className="m-0 text-xs text-[var(--muted)]">支援 JPEG / PNG / WebP，單檔上限 10 MB</p>
        <input
          ref={fileInputRef}
          id="product-image-upload"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) void uploadFiles(e.target.files);
          }}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          <ImagePlus className="h-4 w-4" aria-hidden="true" />
          {uploading ? '上傳中…' : '選擇商品圖片'}
        </Button>
      </div>

      {value.length > 0 ? (
        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 md:grid-cols-4">
          {value.map((url, idx) => (
            <li
              key={`${url}-${idx}`}
              className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]"
            >
              <div className="relative aspect-square bg-[var(--surface-alt)]">
                <img
                  src={url}
                  alt={`商品圖片 ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
                {idx === 0 ? (
                  <span className="absolute top-1.5 left-1.5 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-fg)]">
                    主圖
                  </span>
                ) : null}
              </div>
              <div className="flex items-center justify-between gap-1 border-t border-[var(--border-subtle)] p-1.5">
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label={`將圖片 ${idx + 1} 前移`}
                    disabled={idx === 0}
                    onClick={() => moveImage(idx, -1)}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label={`將圖片 ${idx + 1} 後移`}
                    disabled={idx === value.length - 1}
                    onClick={() => moveImage(idx, 1)}
                  >
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-[var(--err-fg)]"
                  aria-label={`移除圖片 ${idx + 1}`}
                  onClick={() => removeImage(idx)}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
