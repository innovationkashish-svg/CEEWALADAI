import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Eye, EyeOff, ImagePlus, Loader2, MessageCircle, RefreshCw, Send, Trash2, VenetianMask, X } from "lucide-react";
import { toast } from "sonner";
import { adminApiRequest } from "@/lib/adminPush";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { timeAgo, type CommunityPost } from "@/lib/community";

type Filter = "all" | "unanswered" | "hidden";

/** Admin → Community: moderate posts and reply with the verified badge. */
export function AdminCommunity() {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("unanswered");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = (await adminApiRequest("/api/community-admin-list", {})) as { posts: CommunityPost[] };
      setPosts(data.posts);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const moderate = async (action: "hide" | "show" | "delete" | "delete-comment", id: string) => {
    if ((action === "delete" || action === "delete-comment") && !confirm(action === "delete" ? "Delete this post for everyone?" : "Delete this comment?")) return;
    try { await adminApiRequest("/api/community-admin-moderate", { action, id }); await load(); } catch (e) { toast.error((e as Error).message); }
  };

  const shown = posts.filter((p) => filter === "all" || (filter === "hidden" ? p.hidden : !p.adminReplied && !p.author.isAdmin && !p.hidden));
  const counts = {
    all: posts.length,
    unanswered: posts.filter((p) => !p.adminReplied && !p.author.isAdmin && !p.hidden).length,
    hidden: posts.filter((p) => p.hidden).length,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900">Community</h2>
          <p className="text-sm text-slate-500">Reply to students — your replies show as <b>CEE Wala Dai</b> with a blue tick. Anonymous posts show the real name here only.</p>
        </div>
        <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <Announcement onPosted={() => void load()} />

      <div className="flex gap-2">
        {(["unanswered", "all", "hidden"] as Filter[]).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-4 py-2 text-xs font-extrabold capitalize ${filter === f ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600"}`}>
            {f} · {counts[f]}
          </button>
        ))}
      </div>

      {error ? (
        <p className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>
      ) : loading && !posts.length ? (
        <p className="py-10 text-center text-sm text-slate-500">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="rounded-2xl bg-slate-50 py-10 text-center text-sm text-slate-500">{filter === "unanswered" ? "All caught up — every post has a reply." : "No posts here."}</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {shown.map((p) => <AdminPost key={p.id} post={p} onModerate={moderate} onReplied={() => void load()} />)}
        </div>
      )}
    </div>
  );
}

function AdminPost({ post: p, onModerate, onReplied }: { post: CommunityPost; onModerate: (a: "hide" | "show" | "delete" | "delete-comment", id: string) => void; onReplied: () => void }) {
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!reply.trim()) return;
    setBusy(true);
    try { await adminApiRequest("/api/community-admin-reply", { postId: p.id, body: reply.trim() }); setReply(""); toast.success("Reply posted"); onReplied(); } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  };

  return (
    <div className={`rounded-2xl border p-4 ${p.hidden ? "border-rose-200 bg-rose-50/40" : "border-slate-200 bg-white"}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-900">
            {p.author.name}
            {p.author.isAdmin && <BadgeCheck className="h-4 w-4 fill-sky-500 text-white" />}
            {p.author.isAnonymous && <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-white"><VenetianMask className="h-3 w-3" /> posted anonymously</span>}
            {p.hidden && <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">Hidden</span>}
          </p>
          <p className="text-xs text-slate-500">{timeAgo(p.createdAt)} · {p.likes} likes · {p.commentCount} comments</p>
        </div>
        <button onClick={() => onModerate(p.hidden ? "show" : "hide", p.id)} title={p.hidden ? "Show" : "Hide"} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">{p.hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</button>
        <button onClick={() => onModerate("delete", p.id)} title="Delete" className="grid h-8 w-8 place-items-center rounded-lg text-rose-500 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
      </div>
      {p.body && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">{p.body}</p>}
      {p.imageUrl && <a href={p.imageUrl} target="_blank" rel="noreferrer"><img src={p.imageUrl} alt="" className="mt-2 max-h-56 rounded-xl object-cover" /></a>}

      {p.comments.length > 0 && (
        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
          {p.comments.map((c) => (
            <div key={c.id} className={`flex items-start gap-2 rounded-xl px-3 py-2 text-sm ${c.author.isAdmin ? "bg-sky-50" : "bg-slate-50"}`}>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-xs font-bold text-slate-700">
                  {c.author.name}{c.author.isAdmin && <BadgeCheck className="h-3.5 w-3.5 fill-sky-500 text-white" />}
                  {c.author.isAnonymous && <span className="text-[10px] font-semibold text-slate-400">(anonymous)</span>}
                  <span className="font-normal text-slate-400">· {timeAgo(c.createdAt)}</span>
                </p>
                <p className="whitespace-pre-wrap text-slate-800">{c.body}</p>
              </div>
              <button onClick={() => onModerate("delete-comment", c.id)} title="Delete comment" className="text-slate-400 hover:text-rose-500"><X className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        <input value={reply} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void send(); }} placeholder="Reply as CEE Wala Dai…"
          className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-sky-400" />
        <button onClick={() => void send()} disabled={busy || !reply.trim()} className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2 text-sm font-bold text-white disabled:opacity-40">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Reply
        </button>
      </div>
    </div>
  );
}

function Announcement({ onPosted }: { onPosted: () => void }) {
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const post = async () => {
    if (!body.trim() && !file) return;
    setBusy(true);
    try {
      const imageUrl = file ? (await uploadToCloudinary(file, { folder: "community", resourceType: "image" })).secure_url : null;
      await adminApiRequest("/api/community-admin-post", { body: body.trim(), imageUrl });
      setBody(""); setFile(null);
      toast.success("Announcement posted");
      onPosted();
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  };
  return (
    <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4">
      <p className="flex items-center gap-1.5 text-sm font-black text-slate-900"><MessageCircle className="h-4 w-4 text-sky-600" /> Post an announcement <BadgeCheck className="h-4 w-4 fill-sky-500 text-white" /></p>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} placeholder="Share news, tips or results with all students…" className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-sky-400" />
      <div className="mt-2 flex items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-700 ring-1 ring-slate-200">
          <ImagePlus className="h-4 w-4" /> {file ? file.name.slice(0, 24) : "Add image"}
          <input type="file" accept="image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <button onClick={() => void post()} disabled={busy || (!body.trim() && !file)} className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Post
        </button>
      </div>
    </div>
  );
}
