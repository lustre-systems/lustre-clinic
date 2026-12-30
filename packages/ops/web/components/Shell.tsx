import { Link, Outlet } from '@tanstack/react-router';
import icon from '../brand/lustre-systems-icon.svg';
import wordmark from '../brand/lustre-systems-mono.svg';
import wordmarkReverse from '../brand/lustre-systems-reverse.svg';
import { toggleTheme } from '../theme.ts';

const LINK =
    'rounded-full px-4 py-2 font-medium text-muted transition-colors hover:text-ink aria-[current=page]:bg-primary aria-[current=page]:text-on-primary';

function ThemeButton() {
    return (
        <button
            type="button"
            onClick={toggleTheme}
            aria-label="Switch between light and dark"
            className="ml-auto grid size-10 cursor-pointer place-items-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-ink"
        >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="currentColor">
                <path d="M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18Zm0 2v14a7 7 0 0 1 0-14Z" fillRule="evenodd" />
            </svg>
        </button>
    );
}

// The approved files keep empty space to the right of the letters, which the crop leaves out.
const WORDMARK = 'h-[78px] w-[166px] object-cover object-left';

function Footer() {
    return (
        <footer className="mx-auto flex max-w-4xl justify-center px-4 pt-6 pb-12">
            <img src={wordmark} alt="Lustre Systems" className={`theme-light ${WORDMARK}`} />
            <img src={wordmarkReverse} alt="Lustre Systems" className={`theme-dark ${WORDMARK}`} />
        </footer>
    );
}

export function Shell() {
    return (
        <>
            <header className="sticky top-0 z-10 border-line border-b bg-surface/85 backdrop-blur-md">
                <div className="mx-auto flex max-w-4xl items-center gap-x-2 px-4 py-3 sm:gap-x-6">
                    <div className="flex items-center gap-2.5 font-semibold text-base">
                        <img src={icon} alt="" className="size-8 rounded-lg" />
                        <span className="hidden sm:inline">Lustre Systems</span>
                    </div>
                    <nav aria-label="Main" className="flex gap-1">
                        <Link to="/" className={LINK}>
                            Clinics
                        </Link>
                        <Link to="/dependencies" className={LINK}>
                            Updates
                        </Link>
                    </nav>
                    <ThemeButton />
                </div>
            </header>
            <main className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
                <Outlet />
            </main>
            <Footer />
        </>
    );
}
