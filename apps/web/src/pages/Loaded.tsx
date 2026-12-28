import type { ReactNode } from 'react';
import type { Resource } from '../api/useResource.ts';
import { Failure, Loading } from '../ui/States.tsx';

export function Loaded<T>({
  resource,
  retry,
  children,
}: {
  resource: Resource<T>;
  retry: () => void;
  children: (data: T) => ReactNode;
}) {
  if (resource.status === 'loading') return <Loading />;
  if (resource.status === 'failed') return <Failure kind={resource.kind} retry={retry} />;
  return children(resource.data);
}
