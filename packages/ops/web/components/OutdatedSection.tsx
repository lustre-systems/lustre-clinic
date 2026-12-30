import type { Dependency } from '../../server/dependencies/renovate.ts';
import { Note, Section } from './ui.tsx';
import { VersionArrow } from './VersionChanges.tsx';

const CELL = 'px-4 py-2.5 text-left';

export function OutdatedSection({ dependencies }: { dependencies: Dependency[] }) {
    const outdated = dependencies.filter((dependency) => dependency.updates.length > 0);
    const count = `${outdated.length} of ${dependencies.length}`;

    return (
        <Section title="Outdated packages" aside={<span className="text-muted">{count}</span>}>
            {outdated.length === 0 && <Note>Everything is up to date.</Note>}
            {outdated.length > 0 && (
                // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users need focus here to scroll the table.
                <section aria-label="Outdated packages table" tabIndex={0} className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="border-line border-b text-muted text-xs">
                            <tr>
                                <th className={CELL}>Package</th>
                                <th className={CELL}>Update</th>
                                <th className={CELL}>Used in</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                            {outdated.map((dependency) => (
                                <tr key={`${dependency.file} ${dependency.name}`}>
                                    <th className={`${CELL} font-medium`}>{dependency.name}</th>
                                    <td className={CELL}>
                                        {dependency.updates.map((change) => (
                                            <div key={change.to} className="py-0.5">
                                                <VersionArrow change={change} />
                                            </div>
                                        ))}
                                    </td>
                                    <td className={`${CELL} text-muted`}>{dependency.file}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            )}
        </Section>
    );
}
