import { Link, Outlet } from '@tanstack/react-router';
import logo from '../../../app/assets/brand/lustre-clinics-icon-dark.svg';

const LINK =
    'rounded-lg px-3 py-1.5 font-medium text-muted hover:text-ink aria-[current=page]:bg-surface2 aria-[current=page]:text-ink';

export function Shell() {
    return (
        <>
            <header className="border-line border-b bg-surface">
                <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
                    <div className="flex items-center gap-2.5 font-semibold text-base">
                        <img src={logo} alt="" className="size-7" />
                        Lustre Ops
                    </div>
                    <nav aria-label="Main" className="flex gap-1">
                        <Link to="/" className={LINK}>
                            Clinics
                        </Link>
                        <Link to="/dependencies" className={LINK}>
                            Dependencies
                        </Link>
                    </nav>
                </div>
            </header>
            <main className="mx-auto max-w-5xl px-4 py-8">
                <Outlet />
            </main>
        </>
    );
}
