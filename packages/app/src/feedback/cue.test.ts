import { beforeEach, describe, expect, it, jest, mock, onTestFinished } from 'bun:test';

const played: string[] = [];
const appState = { currentState: 'active' };

mock.module('react-native', () => ({ AppState: appState }));
mock.module('../../modules/lustre-cue', () => ({ soundCue: (cue: string) => played.push(cue) }));

const { playCue } = await import('./cue');

let clock = 1_000_000;

beforeEach(() => {
    clock += 10_000;
    jest.useFakeTimers({ now: clock });
    onTestFinished(() => void jest.useRealTimers());
    played.length = 0;
    appState.currentState = 'active';
});

describe('playCue', () => {
    it('plays while the app is on screen', () => {
        playCue('done');
        expect(played).toEqual(['done']);
    });

    it('stays quiet while another app is on screen', () => {
        appState.currentState = 'background';
        playCue('done');
        expect(played).toEqual([]);
    });

    it('plays one failure once, however many places report it', () => {
        playCue('problem');
        playCue('problem');
        expect(played).toEqual(['problem']);
    });

    it('still plays a failure right after a success, and the next success later', () => {
        playCue('done');
        playCue('problem');
        jest.setSystemTime(clock + 1000);
        playCue('done');
        expect(played).toEqual(['done', 'problem', 'done']);
    });
});
