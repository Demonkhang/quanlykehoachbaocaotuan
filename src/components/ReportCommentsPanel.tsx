import React, { useState, useEffect } from 'react';
import { MessageSquare, Send, Trash2, User } from 'lucide-react';
import { fetchReportCommentsApi, addReportCommentApi, deleteReportCommentApi } from '../services/api';

interface CommentItem {
  id: string;
  report_id: string;
  author_account_id: string;
  author_name: string;
  content: string;
  created_at: string;
}

interface ReportCommentsPanelProps {
  reportId: string;
  currentUserId: string;
  isAdmin?: boolean;
}

export const ReportCommentsPanel: React.FC<ReportCommentsPanelProps> = ({
  reportId,
  currentUserId,
  isAdmin = false
}) => {
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!reportId) return;
    setLoading(true);
    fetchReportCommentsApi(reportId)
      .then((res) => {
        if (res.success && Array.isArray(res.comments)) {
          setComments(res.comments);
        }
      })
      .finally(() => setLoading(false));
  }, [reportId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !reportId) return;
    setSending(true);
    try {
      const res = await addReportCommentApi(reportId, text.trim());
      if (res.success && res.comment) {
        setComments((prev) => [...prev, res.comment]);
        setText('');
      }
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await deleteReportCommentApi(id);
    if (res.success) {
      setComments((prev) => prev.filter((c) => c.id !== id));
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wide">
            Ghi chú &amp; Trao đổi ({comments.length})
          </h4>
        </div>
      </div>

      <div className="p-3.5 space-y-3">
        {loading ? (
          <div className="h-14 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />
        ) : comments.length === 0 ? (
          <p className="text-xs text-slate-400 dark:text-slate-500 text-center py-3">
            Chưa có ghi chú trao đổi nào cho báo cáo này.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
            {comments.map((c) => (
              <div
                key={c.id}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 text-xs"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1">
                    <User className="w-3 h-3 text-indigo-500" />
                    {c.author_name}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-slate-400">
                      {c.created_at ? new Date(c.created_at).toLocaleString('vi-VN') : ''}
                    </span>
                    {(c.author_account_id === currentUserId || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => handleDelete(c.id)}
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                        title="Xóa ghi chú"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">{c.content}</p>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSend} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Nhập ý kiến trao đổi, góp ý chỉnh sửa..."
            className="flex-1 px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Gửi</span>
          </button>
        </form>
      </div>
    </div>
  );
};
