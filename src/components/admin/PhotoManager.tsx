import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ImagePlus, LoaderCircle, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { REGION_LABELS, REGIONS, type Region } from "@contracts/types";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const MAX_SIZE = 10 * 1024 * 1024;
const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
type RegionFilter = Region | "all" | "unassigned";

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Не удалось прочитать файл"));
    reader.readAsDataURL(file);
  });
}

export function PhotoManager() {
  const utils = trpc.useUtils();
  const photosQuery = trpc.admin.photos.useQuery(undefined, { refetchOnWindowFocus: false });
  const [fullName, setFullName] = useState("");
  const [uploadRegion, setUploadRegion] = useState<Region | "">("");
  const [regionFilter, setRegionFilter] = useState<RegionFilter>("all");
  const [file, setFile] = useState<File | null>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [confirmIds, setConfirmIds] = useState<number[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const uploadMutation = trpc.admin.upload.useMutation({
    onSuccess: async () => {
      toast.success("Фотография добавлена в игру");
      setFullName("");
      setFile(null);
      setError("");
      if (fileInput.current) fileInput.current.value = "";
      await utils.admin.photos.invalidate();
    },
    onError: (mutationError) => setError(mutationError.message),
  });

  const updateRegionMutation = trpc.admin.updatePhotoRegion.useMutation({
    onSuccess: async ({ region }) => {
      toast.success(`Регион изменён: ${REGION_LABELS[region]}`);
      await utils.admin.photos.invalidate();
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });

  const deleteMutation = trpc.admin.deletePhotos.useMutation({
    onSuccess: async ({ deleted }) => {
      toast.success(deleted === 1 ? "Фотография удалена" : `Удалено фотографий: ${deleted}`);
      setSelected(new Set());
      setConfirmIds([]);
      await utils.admin.photos.invalidate();
    },
    onError: (mutationError) => toast.error(mutationError.message),
  });

  function chooseFile(nextFile?: File) {
    setError("");
    if (!nextFile) return;
    if (!allowedTypes.includes(nextFile.type)) {
      setError("Поддерживаются JPG, PNG и WebP");
      return;
    }
    if (nextFile.size > MAX_SIZE) {
      setError("Размер файла не должен превышать 10 МБ");
      return;
    }
    setFile(nextFile);
  }

  async function handleUpload(event: FormEvent) {
    event.preventDefault();
    if (fullName.trim().length < 2) {
      setError("Введите имя и фамилию человека на фото");
      return;
    }
    if (!uploadRegion) {
      setError("Выберите регион сотрудника");
      return;
    }
    if (!file) {
      setError("Выберите изображение с устройства");
      return;
    }
    try {
      const contentBase64 = await fileToBase64(file);
      uploadMutation.mutate({ fullName, region: uploadRegion, fileName: file.name, contentType: file.type as "image/jpeg" | "image/png" | "image/webp", contentBase64 });
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : "Не удалось прочитать файл");
    }
  }

  function toggle(id: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allRows = photosQuery.data ?? [];
  const rows = allRows.filter((row) => {
    if (regionFilter === "all") return true;
    if (regionFilter === "unassigned") return row.region === null;
    return row.region === regionFilter;
  });
  const unassignedCount = allRows.filter((row) => row.region === null).length;
  const allSelected = rows.length > 0 && rows.every((row) => selected.has(row.id));

  return (
    <>
      <section className="upload-section" aria-labelledby="upload-title">
        <div className="admin-section-title">
          <div><span className="panel-step">Пополнить игру</span><h2 id="upload-title">Добавить фото</h2></div>
          <span className="photo-limit">JPG, PNG или WebP · до 10 МБ</span>
        </div>
        <form className="upload-form" onSubmit={handleUpload} noValidate>
          <div className="upload-fields">
            <div>
              <label htmlFor="employee-name">Имя и фамилия на фото</label>
              <input id="employee-name" value={fullName} onChange={(event) => { setFullName(event.target.value); setError(""); }} placeholder="Например, Иван Петров" maxLength={120} />
            </div>
            <fieldset className="region-fieldset upload-region-field">
              <legend>Регион сотрудника</legend>
              <div className="region-options">
                {REGIONS.map((item) => (
                  <label key={item} className={`region-option ${uploadRegion === item ? "is-selected" : ""}`}>
                    <input
                      className="sr-only"
                      type="radio"
                      name="upload-region"
                      value={item}
                      checked={uploadRegion === item}
                      onChange={() => { setUploadRegion(item); setError(""); }}
                      disabled={uploadMutation.isPending}
                    />
                    {REGION_LABELS[item]}
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="employee-photo">Изображение</label>
              <input ref={fileInput} id="employee-photo" className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseFile(event.target.files?.[0])} />
              <button type="button" className="file-picker" onClick={() => fileInput.current?.click()}>
                <ImagePlus size={20} /><span>{file ? file.name : "Выбрать файл с устройства"}</span>
              </button>
            </div>
          </div>
          {preview && <img className="upload-preview" src={preview} alt="Предпросмотр загружаемой фотографии" />}
          {error && <div className="form-message" role="alert">{error}</div>}
          <button type="submit" className="primary-button" disabled={uploadMutation.isPending}>
            {uploadMutation.isPending ? <LoaderCircle className="spin" size={20} /> : <UploadCloud size={20} />}
            {uploadMutation.isPending ? "Загружаем и проверяем…" : "Добавить фото"}
          </button>
        </form>
      </section>

      <section className="photo-library" aria-labelledby="library-title">
        <div className="admin-section-title library-heading">
          <div><span className="panel-step">База сотрудников</span><h2 id="library-title">{regionFilter === "all" ? "Все фотографии" : regionFilter === "unassigned" ? "Без региона" : REGION_LABELS[regionFilter]}</h2></div>
          {selected.size > 0 && <button type="button" className="danger-button" onClick={() => setConfirmIds([...selected])}><Trash2 size={18} /> Удалить выбранные ({selected.size})</button>}
        </div>
        <div className="region-filter" role="group" aria-label="Фильтр фотографий по региону">
          <button type="button" className={regionFilter === "all" ? "active" : ""} aria-pressed={regionFilter === "all"} onClick={() => { setRegionFilter("all"); setSelected(new Set()); }}>Все <span>{allRows.length}</span></button>
          {REGIONS.map((item) => (
            <button key={item} type="button" className={regionFilter === item ? "active" : ""} aria-pressed={regionFilter === item} onClick={() => { setRegionFilter(item); setSelected(new Set()); }}>
              {REGION_LABELS[item]} <span>{allRows.filter((row) => row.region === item).length}</span>
            </button>
          ))}
          {(unassignedCount > 0 || regionFilter === "unassigned") && <button type="button" className={regionFilter === "unassigned" ? "active" : ""} aria-pressed={regionFilter === "unassigned"} onClick={() => { setRegionFilter("unassigned"); setSelected(new Set()); }}>Без региона <span>{unassignedCount}</span></button>}
        </div>
        {rows.length > 0 && (
          <div className="select-all-row">
            <Checkbox
              className="admin-checkbox"
              checked={allSelected}
              onCheckedChange={(checked) => setSelected(checked ? new Set(rows.map((row) => row.id)) : new Set())}
              aria-label="Выбрать все фотографии"
            />
            <span>{allSelected ? "Снять выделение со всех" : "Выбрать все на странице"}</span>
          </div>
        )}

        {photosQuery.isLoading ? (
          <div className="admin-loading"><LoaderCircle className="spin" /> Загружаем фотографии…</div>
        ) : photosQuery.isError ? (
          <div className="empty-state dark-empty" role="alert"><h3>Не удалось загрузить список</h3><p>{photosQuery.error.message}</p><button type="button" className="secondary-button dark-text" onClick={() => photosQuery.refetch()}><RefreshCw size={18} /> Повторить</button></div>
        ) : rows.length === 0 ? (
          <div className="empty-state dark-empty"><ImagePlus size={36} /><h3>{allRows.length === 0 ? "База фотографий пуста" : "В этом разделе пока пусто"}</h3><p>{allRows.length === 0 ? "Добавьте первого коллегу через форму выше — после этого можно начать игру." : regionFilter === "unassigned" ? "Всем фотографиям назначен регион." : "Добавьте фотографию этого региона через форму выше или выберите другой раздел."}</p></div>
        ) : (
          <div className="photo-grid">
            {rows.map((photo) => (
              <article className={`photo-item ${selected.has(photo.id) ? "is-selected" : ""}`} key={photo.id}>
                <div className="photo-thumb">
                  {photo.url ? <img src={photo.url} alt={photo.fullName} loading="lazy" /> : <span>Превью недоступно</span>}
                  <label className="photo-select">
                    <Checkbox className="admin-checkbox" checked={selected.has(photo.id)} onCheckedChange={() => toggle(photo.id)} aria-label={`Выбрать ${photo.fullName}`} />
                  </label>
                </div>
                <div className="photo-region-control">
                  <select
                    value={photo.region ?? ""}
                    onChange={(event) => updateRegionMutation.mutate({ id: photo.id, region: event.target.value as Region })}
                    disabled={updateRegionMutation.isPending}
                    aria-label={`Регион для ${photo.fullName}`}
                  >
                    {!photo.region && <option value="" disabled>Выберите регион</option>}
                    {REGIONS.map((item) => <option key={item} value={item}>{REGION_LABELS[item]}</option>)}
                  </select>
                </div>
                <div className="photo-item-footer">
                  <div><strong>{photo.fullName}</strong><span>{(photo.size / 1024 / 1024).toFixed(2)} МБ</span></div>
                  <button type="button" className="icon-button danger-icon" onClick={() => setConfirmIds([photo.id])} aria-label={`Удалить фото ${photo.fullName}`}><Trash2 size={19} /></button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <Dialog open={confirmIds.length > 0} onOpenChange={(open) => { if (!open && !deleteMutation.isPending) setConfirmIds([]); }}>
        <DialogContent className="winter-dialog">
          <DialogHeader>
            <DialogTitle>Удалить {confirmIds.length === 1 ? "фотографию" : `фотографии: ${confirmIds.length}`}?</DialogTitle>
            <DialogDescription>Файлы будут удалены без возможности восстановления. Результаты прошлых игр сохранятся.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><button type="button" className="secondary-button dark-text" disabled={deleteMutation.isPending}>Отмена</button></DialogClose>
            <button type="button" className="danger-button" onClick={() => deleteMutation.mutate({ ids: confirmIds })} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending ? <LoaderCircle className="spin" size={18} /> : <Trash2 size={18} />} Удалить
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
