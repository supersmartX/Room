import { CreateRoomForm } from "@/components/create-room-form";
import { Icon, type IconName } from "@/components/icon";
import { InstallButton } from "@/components/install-button";
import { Logo, Mark } from "@/components/logo";
import { RecentRooms } from "@/components/recent-rooms";
import { LIMITS } from "@/lib/config";

const STEPS: { icon: IconName; title: string; text: string; tint: string }[] = [
  { icon: "create-room", title: "Create", text: "Name your room", tint: "text-coral" },
  { icon: "join-room", title: "Invite", text: "Share a link or QR", tint: "text-lilac" },
  { icon: "capture-moment", title: "Capture", text: "Everyone records", tint: "text-lime" },
  { icon: "shared-memory", title: "Collect", text: "One shared gallery", tint: "text-sun" },
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh w-full flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between">
        <Logo size={30} />
        <InstallButton />
      </header>

      <section className="flex flex-1 flex-col justify-center py-8">
        <div className="animate-float mx-auto mb-6 w-44 drop-shadow-[0_20px_40px_rgba(184,162,255,0.25)]">
          <Mark size={176} />
        </div>
        <p className="mb-3 text-center text-xs font-bold tracking-widest uppercase text-coral">✨ Made for December Nights &amp; NYE</p>
        <h1 className="animate-rise text-center text-[2.6rem] font-extrabold leading-[1.02] tracking-[-0.04em]">
          Everyone captures.
          <br />
          <span className="bg-gradient-to-r from-sun via-coral to-lilac bg-clip-text text-transparent">
            ROOM creates.
          </span>
        </h1>
        <p className="mx-auto mt-4 max-w-xs text-center text-base leading-relaxed text-muted">
          Stop chasing friends for party clips. From Christmas dinners to NYE fireworks, start a room, share the QR, and turn every angle into one seamless gallery. No sign-up. No setup.
        </p>

        <div className="mt-8">
          <CreateRoomForm />
        </div>
        <RecentRooms />
      </section>

      <section aria-label="How it works" className="grid grid-cols-2 gap-3">
        {STEPS.map((s, i) => (
          <div key={s.title} className="card p-4">
            <div className="flex items-center justify-between">
              <Icon name={s.icon} className={`size-7 ${s.tint}`} />
              <span className="text-xs font-bold text-muted">0{i + 1}</span>
            </div>
            <p className="mt-3 font-extrabold tracking-tight">{s.title}</p>
            <p className="text-sm text-muted">{s.text}</p>
          </div>
        ))}
      </section>

      <footer className="mt-8 text-center text-xs leading-relaxed text-muted">
        <p>
          Rooms are temporary — everything is deleted automatically after {LIMITS.ttlHours} hours.
        </p>
        <p className="mt-1 opacity-70">room. by SuperSmartX</p>
      </footer>
    </main>
  );
}
