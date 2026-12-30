import { api, type FollowUp, type QueryResult, useLocalQuery } from '../day/data';
import { type FollowUpLists, followUpLists } from './followUp';

export interface FollowUpQuery extends FollowUpLists {
    query: QueryResult<FollowUp[]>;
}

export function useFollowUp(): FollowUpQuery {
    const query = useLocalQuery('requirements-follow-up', api.requirementsToFollowUp);
    return { query, ...followUpLists(query.data ?? []) };
}
