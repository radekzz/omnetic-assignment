import {Box} from '@chakra-ui/react';
import {Navigate, type RouteObject} from 'react-router';
import App from '../App';
import {AuthForm} from '../auth/AuthForm';
import {NewTask} from '../tasks/screens/NewTask';
import {TaskDetail} from '../tasks/screens/TaskDetail';
import {TaskList} from '../tasks/screens/TaskList';
import {TaskScreen} from '../tasks/screens/TaskScreen';
import {NotFound} from './NotFound';
import {PublicOnly, RequireAuth} from './guards';

export const routes: RouteObject[] = [
  {
    element: <App />,
    children: [
      {index: true, element: <Navigate to="/todos" replace />},
      {
        element: <PublicOnly />,
        children: [
          {
            path: 'login',
            element: (
              <Box px="10px">
                <AuthForm key="login" mode="login" />
              </Box>
            ),
          },
          {
            path: 'register',
            element: (
              <Box px="10px">
                <AuthForm key="register" mode="register" />
              </Box>
            ),
          },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            path: 'todos',
            element: <TaskScreen />,
            children: [
              {index: true, element: <TaskList />},
              {path: 'new', element: <NewTask />},
              {path: ':id', element: <TaskDetail key="detail" />},
              {path: ':id/edit', element: <TaskDetail key="detail" editing />},
            ],
          },
        ],
      },
      {path: '*', element: <NotFound />},
    ],
  },
];
