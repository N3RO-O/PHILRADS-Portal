import { PersonAvatar } from '../ui/PersonAvatar';

/** Who did the interview, picked out: their picture (or initials) and name. */
export function Interviewer({ id, name, large }: { id: string | null | undefined; name: string; large?: boolean }) {
  const who = name.trim() || 'Unknown';
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full bg-uplift/15 font-semibold text-uplift ${large ? 'py-1 pl-1 pr-3 text-sm' : 'py-0.5 pl-0.5 pr-2 text-xs'}`}
      title={`Interviewed by ${who}`}
    >
      <PersonAvatar id={id} name={who} size={large ? 'sm' : 'xs'} frame={false} />
      <span className="truncate">{who}</span>
    </span>
  );
}
