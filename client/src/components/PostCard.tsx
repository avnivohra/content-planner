import type { Post } from "../types";

interface Props {
  post: Post;
  onOpen: (post: Post) => void;
}

export default function PostCard({ post, onOpen }: Props) {
  return (
    <button
      className="post-card"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", post.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => onOpen(post)}
      title="Drag to a day, or click to open"
    >
      <div className="post-thumb">
        <img src={post.thumbnail} alt="" />
        {post.kind === "video" && <span className="badge">▶</span>}
      </div>
      <p className="post-caption">{post.caption}</p>
    </button>
  );
}
