import type {ThunkDispatch, UnknownAction} from '@reduxjs/toolkit';
import {zentaskApi as generatedApi, type Todo, type User} from './generated/zentaskApi';

export type {
  CreateTodoRequest,
  LoginRequest,
  RegisterRequest,
  Todo,
  UpdateTodoRequest,
  User,
} from './generated/zentaskApi';

/**
 * A new identity must never see cached data of the previous one, so every successful
 * login, registration, and logout wipes the whole API cache. Mounted query hooks notice
 * that their subscription was removed and subscribe again, so they refetch for the new
 * session. After login/registration the session query is seeded with the returned user,
 * which lets the route guards react without another /api/auth/me round trip.
 */
function resetSession(dispatch: ThunkDispatch<any, unknown, UnknownAction>, user?: User) {
  dispatch(generatedApi.util.resetApiState());
  if (user) dispatch(generatedApi.util.upsertQueryData('getCurrentUser', undefined, user));
}

export const zentaskApi = generatedApi.enhanceEndpoints({
  endpoints: {
    getCurrentUser: {providesTags: ['Session']},
    login: {
      async onQueryStarted(_arg, {dispatch, queryFulfilled}) {
        const {data} = await queryFulfilled.catch(() => ({data: undefined}));
        if (data) resetSession(dispatch, data);
      },
    },
    register: {
      async onQueryStarted(_arg, {dispatch, queryFulfilled}) {
        const {data} = await queryFulfilled.catch(() => ({data: undefined}));
        if (data) resetSession(dispatch, data);
      },
    },
    logout: {
      async onQueryStarted(_arg, {dispatch, queryFulfilled}) {
        const signedOut = await queryFulfilled.then(
          () => true,
          () => false
        );
        if (signedOut) resetSession(dispatch);
      },
    },
    listTodos: {
      providesTags: (result) => [
        {type: 'Todo', id: 'LIST'},
        ...(result ?? []).map(({id}) => ({type: 'Todo' as const, id})),
      ],
    },
    getTodo: {providesTags: (_result, _error, {id}) => [{type: 'Todo', id}]},
    createTodo: {invalidatesTags: [{type: 'Todo', id: 'LIST'}]},
    deleteTodo: {
      invalidatesTags: (_result, _error, {id}) => [
        {type: 'Todo', id: 'LIST'},
        {type: 'Todo', id},
      ],
    },
    updateTodo: {
      async onQueryStarted({id, updateTodoRequest}, {dispatch, getState, queryFulfilled}) {
        const {util, endpoints} = generatedApi;
        const patchListItem = (values: Partial<Todo>) =>
          util.updateQueryData('listTodos', undefined, (todos) => {
            const todo = todos.find((item) => item.id === id);
            if (todo) Object.assign(todo, values);
          });
        const patchDetail = (values: Partial<Todo>) =>
          util.updateQueryData('getTodo', {id}, (todo) => {
            Object.assign(todo, values);
          });

        // Only a pure completion toggle is optimistic; title/description edits wait for the
        // server so the detail heading never shows an unsaved value.
        const fields = Object.keys(updateTodoRequest);
        const optimistic = fields.length === 1 && fields[0] === 'completed';
        // Previous values are remembered per task id (not per array index), so a rollback
        // still hits the right task when the list changed meanwhile (e.g. another delete).
        let previousInList: boolean | undefined;
        let previousInDetail: boolean | undefined;
        if (optimistic) {
          previousInList = endpoints.listTodos
            .select()(getState())
            .data?.find((item) => item.id === id)?.completed;
          previousInDetail = endpoints.getTodo.select({id})(getState()).data?.completed;
          dispatch(patchListItem({completed: updateTodoRequest.completed}));
          dispatch(patchDetail({completed: updateTodoRequest.completed}));
        }

        try {
          const {data} = await queryFulfilled;
          // Write the server version into each cache that holds settled data. A cache with no
          // data or a request still in flight (which may answer with the pre-update state) is
          // invalidated instead, so it refetches once that request settles. In selector results
          // `isLoading` means `status === 'pending'`, so it is true for refetches too (unlike the
          // hook flag of the same name).
          const stale: {type: 'Todo'; id: string}[] = [];
          const list = endpoints.listTodos.select()(getState());
          if (list.data && !list.isLoading) dispatch(patchListItem(data));
          else if (list.isLoading) stale.push({type: 'Todo', id: 'LIST'});
          const detail = endpoints.getTodo.select({id})(getState());
          if (detail.data && !detail.isLoading) dispatch(patchDetail(data));
          else stale.push({type: 'Todo', id});
          if (stale.length) dispatch(util.invalidateTags(stale));
        } catch {
          if (!optimistic) return;
          if (previousInList !== undefined) dispatch(patchListItem({completed: previousInList}));
          if (previousInDetail !== undefined) dispatch(patchDetail({completed: previousInDetail}));
          // Re-sync both caches with the server after a failed optimistic change.
          dispatch(
            util.invalidateTags([
              {type: 'Todo', id},
              {type: 'Todo', id: 'LIST'},
            ])
          );
        }
      },
    },
  },
});

export const {
  useGetCurrentUserQuery,
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useListTodosQuery,
  useGetTodoQuery,
  useCreateTodoMutation,
  useUpdateTodoMutation,
  useDeleteTodoMutation,
} = zentaskApi;
