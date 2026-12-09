import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { BookItem } from '../types';
import recoveredCurriculum from '../data/recoveredCurriculum.json';

export const bookService = {
  async logReading(bookId: string, pages: number): Promise<void> {
    if (!Number.isSafeInteger(pages) || pages < 1 || pages > 10000) throw new Error('Enter a whole number of pages between 1 and 10000.');
    const { error } = await supabase.rpc('save_workspace_record', {
      p_kind: 'target', p_id: `reading:${crypto.randomUUID()}`,
      p_data: { recordType: 'reading_log', bookId, pages }, p_student: null,
    });
    if (error) throw new Error(error.message);
  },
  async fetchBooks(filters?: { subjectId?: string; category?: string; search?: string }): Promise<BookItem[]> {
    if (!isSupabaseConfigured()) return [];

    try {
      let query = supabase
        .from('books')
        .select('*, subjects(name, code), profiles:uploaded_by(full_name)')
        .order('uploaded_at', { ascending: false });

      if (filters?.subjectId && filters.subjectId !== 'all') {
        query = query.eq('subject_id', filters.subjectId);
      }
      if (filters?.category && filters.category !== 'all') {
        query = query.eq('category', filters.category);
      }

      const { data, error } = await query;
      if (error || !data || data.length === 0) {
        return [];
      }

      const { data: { user } } = await supabase.auth.getUser();
      const { data: logs, error: logError } = user ? await supabase.from('workspace_records')
        .select('data,created_at').eq('kind','target').eq('owner_id',user.id).eq('data->>recordType','reading_log') : {data: [], error: null};
      if (logError) throw logError;
      const today = new Date();
      const dayInKarachi = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
      const day = dayInKarachi(today);
      const monday = new Date(day + 'T00:00:00Z');
      monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay()+6)%7);
      const weekStart = monday.toISOString().slice(0,10);
      const progress = (id: string, from = '') => (logs || []).filter(log => log.data.bookId === id && dayInKarachi(new Date(log.created_at)) >= from)
        .reduce((sum,log) => sum + (Number(log.data.pages) || 0),0);
      const mapped = data.map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description || '',
        subjectId: item.subject_id,
        subjectName: item.subjects?.name || 'General Curriculum',
        subjectCode: item.subjects?.code || 'GEN-101',
        category: item.category as BookItem['category'],
        fileName: item.file_name,
        fileUrl: item.file_url,
        coverUrl: recoveredCurriculum.books.find(b => b.fileUrl === item.file_url)?.coverUrl,
        totalPages: recoveredCurriculum.books.find(b => b.fileUrl === item.file_url)?.totalPages,
        currentPage: progress(item.id),
        weeklyPagesRead: progress(item.id,weekStart),
        monthlyPagesRead: progress(item.id,day.slice(0,7)+'-01'),
        fileSize: item.file_size || 'Size unavailable',
        fileType: item.file_type || 'pdf',
        version: item.version || 1,
        uploadedAt: new Date(item.uploaded_at).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        uploadedBy: item.profiles?.full_name || 'Faculty Member',
      }));

      if (filters?.search) {
        const q = filters.search.toLowerCase();
        return mapped.filter(
          (b) =>
            b.title.toLowerCase().includes(q) ||
            b.subjectName.toLowerCase().includes(q) ||
            b.description.toLowerCase().includes(q)
        );
      }

      return mapped;
    } catch {
      return [];
    }
  },

  async uploadBook(params: {
    title: string;
    description: string;
    subjectId: string;
    category: BookItem['category'];
    file: File;
    uploadedBy?: string;
  }): Promise<{ book: BookItem | null; error: Error | null }> {
    // 1. Validate File Size (Max 50MB)
    const MAX_SIZE = 50 * 1024 * 1024;
    if (params.file.size > MAX_SIZE) {
      return { book: null, error: new Error('File exceeds maximum allowable size of 50 MB.') };
    }

    // 2. Validate Allowed Extensions
    const ext = params.file.name.split('.').pop()?.toLowerCase() || '';
    if (!['pdf', 'docx', 'doc', 'epub', 'zip'].includes(ext)) {
      return {
        book: null,
        error: new Error('Invalid document format. Only PDF, Word (DOCX), EPUB and ZIP archives are permitted.'),
      };
    }

    const fileSizeStr = `${(params.file.size / (1024 * 1024)).toFixed(1)} MB`;

    if (!isSupabaseConfigured()) {
      return { book: null, error: new Error('Database storage is not configured. The book was not uploaded.') };
    }

    try {
      // Upload file to private 'course-books' bucket
      const sanitizedName = params.file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const storagePath = `${params.subjectId}/${Date.now()}_${sanitizedName}`;

      const { error: storageError } = await supabase.storage
        .from('course-books')
        .upload(storagePath, params.file, {
          cacheControl: '3600',
          upsert: true,
        });

      if (storageError) {
        return { book: null, error: new Error(storageError.message) };
      }

      // Record in public.books table
      const { data, error: dbError } = await supabase
        .from('books')
        .insert({
          title: params.title,
          description: params.description,
          subject_id: params.subjectId,
          category: params.category,
          file_name: params.file.name,
          file_url: storagePath,
          file_size: fileSizeStr,
          file_type: ext,
          version: 1,
          uploaded_by: params.uploadedBy,
        })
        .select('*, subjects(name, code)')
        .single();

      if (dbError) {
        return { book: null, error: new Error(dbError.message) };
      }

      return {
        book: {
          id: data.id,
          title: data.title,
          description: data.description || '',
          subjectId: data.subject_id,
          subjectName: data.subjects?.name || 'General Course',
          subjectCode: data.subjects?.code || 'GEN-101',
          category: data.category as BookItem['category'],
          fileName: data.file_name,
          fileUrl: data.file_url,
          fileSize: data.file_size,
          fileType: data.file_type,
          version: data.version,
          uploadedAt: new Date(data.uploaded_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          uploadedBy: 'Faculty Member',
        },
        error: null,
      };
    } catch (err: any) {
      return { book: null, error: new Error(err.message) };
    }
  },

  async updateBook(
    bookId: string,
    updates: {
      title?: string;
      description?: string;
      category?: BookItem['category'];
      subjectId?: string;
    }
  ): Promise<{ success: boolean; error: Error | null }> {
    if (!isSupabaseConfigured()) {
      return { success: true, error: null };
    }

    const payload: Record<string, any> = {};
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.description !== undefined) payload.description = updates.description;
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.subjectId !== undefined) payload.subject_id = updates.subjectId;
    payload.updated_at = new Date().toISOString();

    const { error } = await supabase.from('books').update(payload).eq('id', bookId);
    if (error) {
      return { success: false, error: new Error(error.message) };
    }
    return { success: true, error: null };
  },

  async replaceBookFile(bookId: string, newFile: File): Promise<{ success: boolean; error: Error | null }> {
    const ext = newFile.name.split('.').pop()?.toLowerCase() || '';
    const fileSizeStr = `${(newFile.size / (1024 * 1024)).toFixed(1)} MB`;

    if (!isSupabaseConfigured()) {
      return { success: true, error: null };
    }

    try {
      const sanitizedName = newFile.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const storagePath = `updates/${Date.now()}_${sanitizedName}`;

      const { error: storageError } = await supabase.storage
        .from('course-books')
        .upload(storagePath, newFile, { upsert: true });

      if (storageError) throw storageError;

      const { error: updateError } = await supabase
        .from('books')
        .update({
          file_name: newFile.name,
          file_url: storagePath,
          file_size: fileSizeStr,
          file_type: ext,
          version: supabase.rpc('increment_version', { row_id: bookId }) || 2,
          updated_at: new Date().toISOString(),
        })
        .eq('id', bookId);

      if (updateError) throw updateError;

      return { success: true, error: null };
    } catch (err: any) {
      return { success: false, error: new Error(err.message) };
    }
  },

  async deleteBook(bookId: string): Promise<{ success: boolean; error: Error | null }> {
    if (!isSupabaseConfigured()) return {success:false,error:new Error('Database is not configured. Book was not deleted.')};

    const { error } = await supabase.from('books').delete().eq('id', bookId);
    if (error) {
      return { success: false, error: new Error(error.message) };
    }
    return { success: true, error: null };
  },

  async getSignedDownloadUrl(filePath: string): Promise<{ signedUrl: string | null; error: Error | null }> {
    // Only known, bundled textbooks use public paths; uploads remain signed/private.
    if (recoveredCurriculum.books.some(book => book.fileUrl === filePath)) {
      return { signedUrl: filePath, error: null };
    }
    if (!isSupabaseConfigured()) {
      if (filePath && (filePath.startsWith('/') || filePath.startsWith('http') || filePath.startsWith('books/'))) {
        const cleanPath = filePath.startsWith('/') ? filePath : `/${filePath}`;
        return { signedUrl: cleanPath, error: null };
      }
      return { signedUrl: filePath || '/books/computer_science_11_itseries.pdf', error: null };
    }

    const { data, error } = await supabase.storage
      .from('course-books')
      .createSignedUrl(filePath, 3600); // 60 mins

    if (error) {
      return { signedUrl: null, error: new Error(error.message) };
    }
    return { signedUrl: data.signedUrl, error: null };
  },
};
