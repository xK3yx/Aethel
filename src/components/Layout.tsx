import { Link, Outlet } from 'react-router-dom';
import { ThemeToggle } from './ThemeToggle';
import { MiniPlayer } from './MiniPlayer';
import { AuthPanel } from './AuthPanel';

export function Layout() {
  return (
    <div className="flex min-h-full flex-col bg-bg text-fg">
      <header className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="font-serif text-xl font-semibold tracking-tight text-fg focus-visible:outline-2 focus-visible:outline-accent"
        >
          Aethel
        </Link>
        <div className="flex items-center gap-2">
          <AuthPanel />
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <MiniPlayer />
    </div>
  );
}
