export function PageHead({ title, children, aside }: { title: string; children?: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-[26px] sm:text-[30px] font-bold leading-tight">{title}</h1>{children && <p className="mt-1 max-w-[70ch] text-muted">{children}</p>}</div>
      {aside}
    </div>
  );
}
