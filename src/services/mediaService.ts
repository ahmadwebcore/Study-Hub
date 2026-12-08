import { supabase } from "../lib/supabase";
import { workspaceStore } from "./workspaceStore";
export interface MediaItem {
  id: string;
  name: string;
  originalName: string;
  category: "syllabus" | "submission" | "book" | "image" | "notes";
  fileType: "pdf" | "doc" | "docx" | "image" | "text";
  fileUrl: string;
  thumbnailUrl?: string;
  fileSizeBytes: number;
  formattedSize: string;
  uploadedBy: string;
  uploadedByRole: "teacher" | "student";
  subjectId?: string;
  subjectName?: string;
  subjectCode?: string;
  uploadedAt: string;
  description?: string;
  tasksGenerated?: boolean;
}

class MediaService {
  getMediaItems(category?: string, search?: string): MediaItem[] {
    return workspaceStore
      .list<MediaItem>("media")
      .filter(
        (item) =>
          (!category ||
            category === "all" ||
            item.category === category ||
            (category === "documents" && item.fileType !== "image")) &&
          (!search ||
            `${item.name} ${item.description || ""}`
              .toLowerCase()
              .includes(search.toLowerCase())),
      );
  }
  async fetchMediaItems(category?: string, search?: string) {
    return Promise.all(
      this.getMediaItems(category, search).map(async (item) => {
        const { data, error } = await supabase.storage
          .from("workspace-media")
          .createSignedUrl(item.fileUrl, 3600);
        if (error) throw new Error(error.message);
        return {
          ...item,
          fileUrl: data.signedUrl,
          thumbnailUrl: item.fileType === "image" ? data.signedUrl : undefined,
        };
      }),
    );
  }
  async addMediaItem(
    item: Partial<MediaItem>,
    file?: File,
  ): Promise<MediaItem> {
    if (!file || !workspaceStore.user)
      throw new Error("Choose an actual file and sign in before uploading.");
    if (file.size > 50 * 1024 * 1024)
      throw new Error("File must be smaller than 50 MB.");
    const path = `${workspaceStore.user.id}/${crypto.randomUUID()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const { error } = await supabase.storage
      .from("workspace-media")
      .upload(path, file);
    if (error) throw new Error(error.message);
    const record: MediaItem & { storagePath: string } = {
      ...item,
      id: crypto.randomUUID(),
      name: item.name || file.name,
      originalName: file.name,
      category: item.category || "notes",
      fileType: item.fileType || "pdf",
      fileUrl: path,
      storagePath: path,
      fileSizeBytes: file.size,
      formattedSize: `${(file.size / 1024 / 1024).toFixed(2)} MB`,
      uploadedBy: workspaceStore.user.name,
      uploadedByRole: workspaceStore.user.role,
      uploadedAt: new Date().toISOString(),
    };
    try {
      return await workspaceStore.put("media", record);
    } catch (error) {
      await supabase.storage.from("workspace-media").remove([path]);
      throw error;
    }
  }
  async deleteMediaItem(id: string) {
    const item = this.getMediaItems().find((x) => x.id === id);
    await workspaceStore.remove("media", id);
    if (item) {
      const { error } = await supabase.storage
        .from("workspace-media")
        .remove([item.fileUrl]);
      if (error) throw new Error(error.message);
    }
    return true;
  }
  async markTasksGenerated(id: string) {
    const item = this.getMediaItems().find((x) => x.id === id);
    if (item)
      await workspaceStore.put("media", { ...item, tasksGenerated: true });
  }
  getMediaStats() {
    const items = this.getMediaItems();
    return {
      total: items.length,
      totalFiles: items.length,
      pdfs: items.filter((i) => i.fileType === "pdf").length,
      images: items.filter((i) => i.fileType === "image").length,
      documents: items.filter((i) => i.fileType !== "image").length,
      totalSize: items.reduce((n, i) => n + i.fileSizeBytes, 0),
      totalSizeMB: (
        items.reduce((n, i) => n + i.fileSizeBytes, 0) /
        1024 /
        1024
      ).toFixed(1),
    };
  }
}
export const mediaService = new MediaService();
