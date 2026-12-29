import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, Ban, Flag, Heart, ImagePlus, Loader2, MessageCircle, MoreHorizontal, RefreshCw, Send, Share2, Trash2, VenetianMask, X } from "lucide-react";
import { toast } from "sonner";
import { SafetyProvider, useSafety } from "@/components/community/Safety";
import { SignInPrompt } from "@/components/SignInPrompt";
import { AppShell } from "@/components/AppShell";
import { useBackHandler } from "@/components/BackButtonManager";
import { useAuth } from "@/contexts/AuthContext";
import { useOnRefresh } from "@/lib/refresh";
import {
  addComment, createPost, deleteMine, fetchFeed, timeAgo, toggleLike, uploadCommunityImage,
  type CommunityAuthor, type CommunityComment, type CommunityPost,
} from "@/lib/community";

export const Route = createFileRoute("/community")({
  head: () => ({ meta: [{ title: "Community — CEE Wala Dai" }] }),
  component: CommunityPage,
});

const card = "rounded-[20px] bg-white shadow-[0_1px_2px_rgba(46,16,101,0.06),0_4px_16px_rgba(46,16,101,0.05)]";

function CommunityPage() {
  const { user } = useAuth();
  if (!user) return <AppShell><SignInPrompt title="Join the community" text="Ask doubts, share tips and get answers from other CEE students. You need an account to post and read." /></AppShell>;
  return <Feed />;
}

function Feed() {
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [composer, setComposer] = useState(false);
  const [rulesAccepted, setRulesAccepted] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await fetchFeed(uid);
      setPosts(data.posts);
      setHasMore(data.hasMore);
      setRulesAccepted(data.termsAccepted);
      setState("ready");
    } catch {
      setState((s) => (s === "ready" ? s : "error"));
    }
  }, [uid]);

  useEffect(() => { void load(); }, [load]);
  useOnRefresh(load);
  useEffect(() => {
    const onFocus = () => { void load(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };
  const loadMore = async () => {
    const last = posts[posts.length - 1];
    if (!last) return;
    try {
      const data = await fetchFeed(uid, last.createdAt);
      setPosts((p) => [...p, ...data.posts.filter((n) => !p.some((o) => o.id === n.id))]);
      setHasMore(data.hasMore);
    } catch (e) { toast.error((e as Error).message); }
  };
  const patch = (id: string, fn: (p: CommunityPost) => CommunityPost) => setPosts((list) => list.map((p) => (p.id === id ? fn(p) : p)));

  return (
    <SafetyProvider uid={uid} accepted={rulesAccepted} onAccepted={() => setRulesAccepted(true)} onChanged={() => void load()}>
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Community</h1>
            <p className="text-sm text-slate-500">Ask doubts, share tips, help each other.</p>
          </div>
          <button onClick={() => void refresh()} aria-label="Refresh" className="grid h-10 w-10 place-items-center rounded-full bg-white text-brand-700 shadow-sm hover:bg-brand-50">
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* compose prompt */}
        <button onClick={() => setComposer(true)} className={`${card} flex w-full items-center gap-3 p-3 text-left transition hover:shadow-md`}>
          <PersonAvatar author={{ name: user?.fullName || "You", avatar: user?.avatar ?? null, isAdmin: false, isAnonymous: false, isMe: true }} size={42} />
          <span className="flex-1 rounded-full bg-slate-100 px-4 py-2.5 text-sm text-slate-500">Ask a doubt or share something…</span>
          <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-100 text-brand-700"><ImagePlus className="h-5 w-5" /></span>
        </button>

        {state === "loading" ? (
          Array.from({ length: 3 }, (_, i) => (
            <div key={i} className={`${card} space-y-3 p-4`}>
              <div className="flex items-center gap-3"><span className="h-10 w-10 animate-pulse rounded-full bg-slate-100" /><span className="h-3 w-32 animate-pulse rounded bg-slate-100" /></div>
              <span className="block h-3 w-full animate-pulse rounded bg-slate-100" /><span className="block h-3 w-2/3 animate-pulse rounded bg-slate-100" />
            </div>
          ))
        ) : state === "error" ? (
          <div className={`${card} p-8 text-center`}>
            <p className="font-bold text-slate-900">Community isn't available right now</p>
            <p className="mt-1 text-sm text-slate-500">Please check your internet and try again.</p>
            <button onClick={() => void refresh()} className="mt-4 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white">Try again</button>
          </div>
        ) : posts.length === 0 ? (
          <div className={`${card} p-8 text-center`}>
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-100 text-brand-700"><MessageCircle className="h-7 w-7" /></span>
            <p className="mt-3 font-bold text-slate-900">Start the first conversation</p>
            <p className="mt-1 text-sm text-slate-500">Post a doubt and other CEE students can reply.</p>
            <button onClick={() => setComposer(true)} className="mt-4 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white">Create a post</button>
          </div>
        ) : (
          <>
            {posts.map((p) => <PostCard key={p.id} post={p} uid={uid} onChange={(fn) => patch(p.id, fn)} onRemoved={() => setPosts((l) => l.filter((x) => x.id !== p.id))} onReload={load} />)}
            {hasMore && <button onClick={() => void loadMore()} className="w-full rounded-2xl bg-white py-3 text-sm font-bold text-brand-700 shadow-sm hover:bg-brand-50">Load more posts</button>}
          </>
        )}
      </div>

      <Composer open={composer} onClose={() => setComposer(false)} uid={uid} me={user?.fullName || "You"} avatar={user?.avatar ?? null} onPosted={() => { setComposer(false); void load(); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
    </AppShell>
    </SafetyProvider>
  );
}

/* ── author bits ── */

function PersonAvatar({ author, size = 40 }: { author: CommunityAuthor; size?: number }) {
  if (author.isAdmin) {
    return <span className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-white ring-2 ring-sky-200" style={{ width: size, height: size }}><img src="/logo.png" alt="CEE Wala Dai" className="h-full w-full object-contain" /></span>;
  }
  if (author.isAnonymous && !author.avatar) {
    return <span className="grid shrink-0 place-items-center rounded-full bg-slate-200 text-slate-600" style={{ width: size, height: size }}><VenetianMask style={{ width: size * 0.5, height: size * 0.5 }} /></span>;
  }
  const initials = author.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-brand-100 font-bold text-brand-700" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {author.avatar ? <img src={author.avatar} alt="" className="h-full w-full object-cover" /> : initials}
    </span>
  );
}

function AuthorName({ author, className = "" }: { author: CommunityAuthor; className?: string }) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-1 ${className}`}>
      <span className="truncate font-bold text-slate-900">{author.name}</span>
      {author.isAdmin && <BadgeCheck className="h-4 w-4 shrink-0 fill-sky-500 text-white" aria-label="Verified admin" />}
    </span>
  );
}

/* ── post card ── */

function PostCard({ post, uid, onChange, onRemoved, onReload }: {
  post: CommunityPost; uid: string;
  onChange: (fn: (p: CommunityPost) => CommunityPost) => void; onRemoved: () => void; onReload: () => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [menu, setMenu] = useState(false);
  const [viewer, setViewer] = useState(false);
  const [burst, setBurst] = useState(0);
  const safety = useSafety();
  const long = post.body.length > 280;

  const like = async () => {
    if (!uid) { toast.error("Please log in to like posts."); return; }
    const was = post.liked;
    onChange((p) => ({ ...p, liked: !was, likes: p.likes + (was ? -1 : 1) }));
    if (!was) setBurst((b) => b + 1);
    try {
      const r = await toggleLike(uid, post.id);
      onChange((p) => ({ ...p, liked: r.liked, likes: r.likes }));
    } catch (e) {
      onChange((p) => ({ ...p, liked: was, likes: p.likes + (was ? 1 : -1) }));
      toast.error((e as Error).message);
    }
  };

  const share = async () => {
    const text = `${post.body.slice(0, 200)}\n\n— shared from CEE Wala Dai Community`;
    try {
      if (navigator.share) await navigator.share({ text, url: `${location.origin}/community` });
      else { await navigator.clipboard.writeText(text); toast.success("Copied to clipboard"); }
    } catch { /* cancelled */ }
  };

  const remove = async () => {
    setMenu(false);
    if (!confirm("Delete this post?")) return;
    try { await deleteMine(uid, { postId: post.id }); onRemoved(); toast.success("Post deleted"); } catch (e) { toast.error((e as Error).message); }
  };

  const admin = post.comments.filter((c) => c.author.isAdmin);
  const others = post.comments.filter((c) => !c.author.isAdmin);
  const visible = showAll ? post.comments : [...admin, ...others.slice(-1)];
  const hiddenCount = post.comments.length - visible.length;

  return (
    <motion.article layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`${card} overflow-hidden ${post.author.isAdmin ? "ring-1 ring-sky-200" : ""}`}>
      {/* header */}
      <div className="flex items-center gap-3 px-4 pt-4">
        <PersonAvatar author={post.author} size={42} />
        <div className="min-w-0 flex-1 leading-tight">
          <AuthorName author={post.author} className="text-[15px]" />
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            {post.author.isAdmin ? <span className="font-semibold text-sky-600">Official</span> : post.author.isAnonymous ? <span>Anonymous</span> : <span>Student</span>}
            <span>·</span><span>{timeAgo(post.createdAt)}</span>
          </p>
        </div>
        {!post.author.isAdmin && (
          <div className="relative">
            <button onClick={() => setMenu((v) => !v)} aria-label="Post options" className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100"><MoreHorizontal className="h-5 w-5" /></button>
            {menu && (
              <div className="absolute right-0 top-10 z-10 w-44 overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-slate-100">
                {post.author.isMe ? (
                  <button onClick={() => void remove()} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50"><Trash2 className="h-4 w-4" /> Delete post</button>
                ) : (
                  <>
                    <button onClick={() => { setMenu(false); safety.report({ postId: post.id, author: post.author }); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Flag className="h-4 w-4" /> Report post</button>
                    <button onClick={() => { setMenu(false); safety.block({ postId: post.id, author: post.author }); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50"><Ban className="h-4 w-4" /> Block student</button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* body */}
      {post.body && (
        <div className="px-4 pt-3">
          <p className={`whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-800 ${!expanded && long ? "line-clamp-5" : ""}`}>{post.body}</p>
          {long && <button onClick={() => setExpanded((v) => !v)} className="mt-1 text-sm font-semibold text-brand-700">{expanded ? "Show less" : "Read more"}</button>}
        </div>
      )}
      {post.imageUrl && (
        <button onClick={() => setViewer(true)} className="mt-3 block w-full bg-slate-100">
          <img src={post.imageUrl} alt="" loading="lazy" className="max-h-[440px] w-full object-cover" />
        </button>
      )}

      {post.adminReplied && !post.author.isAdmin && (
        <div className="mx-4 mt-3 inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
          <BadgeCheck className="h-3.5 w-3.5 fill-sky-500 text-white" /> Answered by CEE Wala Dai
        </div>
      )}

      {/* actions */}
      <div className="mt-2 flex items-center gap-1 border-t border-slate-100 px-2 py-1.5">
        <button onClick={() => void like()} className={`relative flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-semibold transition ${post.liked ? "text-rose-600" : "text-slate-500 hover:bg-slate-50"}`}>
          <motion.span key={burst} animate={burst && post.liked ? { scale: [1, 1.35, 1] } : {}} transition={{ duration: 0.35 }}>
            <Heart className="h-5 w-5" fill={post.liked ? "currentColor" : "none"} />
          </motion.span>
          {post.likes > 0 ? post.likes : "Like"}
        </button>
        <button onClick={() => { setShowAll(true); setTimeout(() => document.getElementById(`c-${post.id}`)?.focus(), 50); }} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-semibold text-slate-500 hover:bg-slate-50">
          <MessageCircle className="h-5 w-5" /> {post.commentCount > 0 ? post.commentCount : "Comment"}
        </button>
        <button onClick={() => void share()} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-semibold text-slate-500 hover:bg-slate-50">
          <Share2 className="h-5 w-5" /> Share
        </button>
      </div>

      {/* comments */}
      {(post.comments.length > 0 || showAll) && (
        <div className="space-y-2.5 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
          {hiddenCount > 0 && <button onClick={() => setShowAll(true)} className="text-sm font-semibold text-slate-500 hover:text-brand-700">View all {post.comments.length} comments</button>}
          {visible.map((c) => <CommentRow key={c.id} comment={c} uid={uid} onDeleted={() => void onReload()} />)}
          <CommentBox postId={post.id} uid={uid} onSent={() => { setShowAll(true); void onReload(); }} />
        </div>
      )}
      {post.comments.length === 0 && !showAll && (
        <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3"><CommentBox postId={post.id} uid={uid} onSent={() => { setShowAll(true); void onReload(); }} /></div>
      )}

      <AnimatePresence>
        {viewer && post.imageUrl && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setViewer(false)} className="fixed inset-0 z-[90] grid place-items-center bg-black/90 p-3">
            <button aria-label="Close" className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white"><X className="h-5 w-5" /></button>
            <img src={post.imageUrl} alt="" className="max-h-full max-w-full rounded-lg object-contain" />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

function CommentRow({ comment: c, uid, onDeleted }: { comment: CommunityComment; uid: string; onDeleted: () => void }) {
  const safety = useSafety();
  const remove = async () => {
    if (!confirm("Delete this comment?")) return;
    try { await deleteMine(uid, { commentId: c.id }); onDeleted(); } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <div className="flex gap-2.5">
      <PersonAvatar author={c.author} size={32} />
      <div className="min-w-0 flex-1">
        <div className={`rounded-2xl px-3 py-2 ${c.author.isAdmin ? "border border-sky-200 bg-sky-50" : "bg-white shadow-sm"}`}>
          <AuthorName author={c.author} className="text-[13px]" />
          {c.author.isAdmin && <span className="ml-1.5 rounded bg-sky-500 px-1 py-px align-middle text-[9px] font-bold uppercase text-white">Admin</span>}
          <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{c.body}</p>
        </div>
        <p className="mt-0.5 flex gap-3 px-2 text-[11px] text-slate-400">
          {timeAgo(c.createdAt)}
          {c.author.isMe ? (
            <button onClick={() => void remove()} className="font-semibold hover:text-rose-600">Delete</button>
          ) : !c.author.isAdmin && (
            <>
              <button onClick={() => safety.report({ commentId: c.id, author: c.author })} className="font-semibold hover:text-slate-700">Report</button>
              <button onClick={() => safety.block({ commentId: c.id, author: c.author })} className="font-semibold hover:text-rose-600">Block</button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function CommentBox({ postId, uid, onSent }: { postId: string; uid: string; onSent: () => void }) {
  const [text, setText] = useState("");
  const [anon, setAnon] = useState(false);
  const [busy, setBusy] = useState(false);
  const { acceptRules } = useSafety();
  const send = async () => {
    if (!text.trim() || busy) return;
    if (!uid) { toast.error("Please log in to comment."); return; }
    if (!(await acceptRules())) return;
    setBusy(true);
    try { await addComment(uid, postId, text.trim(), anon); setText(""); onSent(); } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  };
  return (
    <div className="flex items-center gap-2">
      <button onClick={() => setAnon((v) => !v)} aria-label={anon ? "Commenting anonymously" : "Comment anonymously"} title={anon ? "Anonymous on" : "Comment anonymously"}
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition ${anon ? "bg-slate-800 text-white" : "bg-white text-slate-400 shadow-sm"}`}>
        <VenetianMask className="h-4 w-4" />
      </button>
      <input id={`c-${postId}`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void send(); }}
        maxLength={1000} placeholder={anon ? "Comment anonymously…" : "Write a comment…"}
        className="min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm outline-none focus:border-brand-400" />
      <button onClick={() => void send()} disabled={!text.trim() || busy} aria-label="Send comment" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-700 text-white disabled:opacity-40">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
      </button>
    </div>
  );
}

/* ── composer ── */

function Composer({ open, onClose, uid, me, avatar, onPosted }: { open: boolean; onClose: () => void; uid: string; me: string; avatar: string | null; onPosted: () => void }) {
  useBackHandler(open, onClose);
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [anon, setAnon] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { acceptRules } = useSafety();

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const submit = async () => {
    if (busy || (!body.trim() && !file)) return;
    if (!uid) { toast.error("Please log in to post."); return; }
    if (!(await acceptRules())) return;
    setBusy(true);
    try {
      const imageUrl = file ? await uploadCommunityImage(uid, file) : null;
      await createPost(uid, { body: body.trim(), imageUrl, anonymous: anon });
      setBody(""); setFile(null); setAnon(false);
      toast.success("Posted!");
      onPosted();
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/40 md:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !busy && onClose()}>
          <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 36 }}
            onClick={(e) => e.stopPropagation()} className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl bg-white md:rounded-3xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <button onClick={onClose} disabled={busy} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
              <p className="font-bold text-slate-900">Create post</p>
              <button onClick={() => void submit()} disabled={busy || (!body.trim() && !file)} className="flex items-center gap-1.5 rounded-full bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} Post
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <div className="flex items-center gap-3">
                <PersonAvatar author={{ name: anon ? "Anonymous" : me, avatar: anon ? null : avatar, isAdmin: false, isAnonymous: anon, isMe: true }} size={42} />
                <div>
                  <p className="font-bold text-slate-900">{anon ? "Anonymous student" : me}</p>
                  <button onClick={() => setAnon((v) => !v)} className={`mt-0.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition ${anon ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-600"}`}>
                    <VenetianMask className="h-3.5 w-3.5" /> {anon ? "Posting anonymously" : "Post anonymously"}
                  </button>
                </div>
              </div>
              {anon && <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">Other students won't see your name. CEE Wala Dai admins can still see who posted, to keep the community safe.</p>}

              <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={5} autoFocus
                placeholder="What's your doubt or tip? Add a photo of the question if it helps."
                className="mt-3 w-full resize-none border-0 text-[15px] leading-relaxed text-slate-900 outline-none placeholder:text-slate-400" />
              <p className="text-right text-[11px] text-slate-400">{body.length}/2000</p>

              {preview && (
                <div className="relative mt-2 overflow-hidden rounded-2xl bg-slate-100">
                  <img src={preview} alt="" className="max-h-72 w-full object-contain" />
                  <button onClick={() => setFile(null)} aria-label="Remove photo" className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white"><X className="h-4 w-4" /></button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
              <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
              <button onClick={() => input.current?.click()} className="flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100">
                <ImagePlus className="h-5 w-5" /> {file ? "Change photo" : "Add photo"}
              </button>
              <p className="ml-auto text-xs text-slate-400">Be kind. No spam.</p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
