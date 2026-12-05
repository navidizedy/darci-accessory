/** آواتار کاربر در پنل ادمین: عکس پروفایل، و در صورت نبودن عکس، حرف اول نام */
export function UserAvatar({ src, name, size = 36 }: { src?: string | null; name: string; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-ink text-paper"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        name.charAt(0)
      )}
    </span>
  );
}
