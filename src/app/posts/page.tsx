import { Suspense } from "react";
import { PostsBoard } from "@/components/PostsBoard";

export default function PostsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-zinc-200 bg-white p-12 text-center text-sm text-zinc-500">
          Onay merkezi yükleniyor…
        </div>
      }
    >
      <PostsBoard />
    </Suspense>
  );
}
