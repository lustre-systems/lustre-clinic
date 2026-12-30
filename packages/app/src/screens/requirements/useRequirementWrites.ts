import { playCue } from '../../feedback';
import { type MutationResult, useLocalMutation } from '../day/data/hooks';

type Job = () => Promise<void>;

/** One write at a time on a patient's requirements, whichever it is. */
export function useRequirementWrites(): MutationResult<Job, void> {
    return useLocalMutation(async (job: Job) => {
        await job();
        playCue('done');
    });
}
