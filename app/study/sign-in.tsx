'use client';

import { z } from 'zod';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { LibraryBig, LogIn } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type FormEvent } from 'react';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent } from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import { json, send } from './requests';
import { ErrorMessage, field, sessionKey, sessionSchema } from './study-ui';

const googleSignInSchema = z.object({ url: z.url({ protocol: /^https?$/ }) });

export function SignIn({ isConfigured, hasGoogleError }: {
  isConfigured: boolean;
  hasGoogleError: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const client = useQueryClient();
  const router = useRouter();
  const signIn = useMutation({
    mutationFn: (data: { email: string; password: string }) =>
      send('/api/session', sessionSchema, json('POST', data)),
    onSuccess: session => {
      client.setQueryData(sessionKey, session);
      router.refresh();
    },
  });
  const googleSignIn = useMutation({
    mutationFn: () => send('/api/session/google', googleSignInSchema, { method: 'POST' }),
    onSuccess: ({ url }) => window.location.assign(url),
  });
  useEffect(() => heading.current?.focus(), []);

  function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    signIn.mutate({ email: String(data.get('email')), password: String(data.get('password')) });
  }

  return (
    <Card className="mx-auto mt-6 max-w-lg sm:mt-14">
      <CardContent>
      <span className="mb-4 grid size-12 place-items-center rounded-xl bg-ward-mint text-primary">
        <LibraryBig aria-hidden="true" />
      </span>
      <h1 className="text-4xl" ref={heading} tabIndex={-1}>
        Sign in to Ward Rounds
      </h1>
      <p className="text-ward-muted">Use your pilot account to open your study library.</p>
      {!isConfigured && <p role="status">Pilot sign-in is unavailable right now.</p>}
      {hasGoogleError && (
        <p className="font-bold text-[#9b302a]" role="alert">
          Google sign-in could not be completed. Try again with your pilot account.
        </p>
      )}
      <Button variant="outline" className="mt-2 min-h-11 w-full"
        disabled={!isConfigured || googleSignIn.isPending} onClick={() => googleSignIn.mutate()}>
        {googleSignIn.isPending ? 'Connecting to Google…' : 'Continue with Google'}
      </Button>
      <ErrorMessage error={googleSignIn.error} />
      <form className="mt-5 grid gap-4" onSubmit={handleSignIn}>
        <label className={field}>
          Email
          <Input className="h-11" type="email" name="email"
            autoComplete="username" required />
        </label>
        <label className={field}>
          Password
          <Input className="h-11" type="password" name="password"
            autoComplete="current-password" required maxLength={256} />
        </label>
        <ErrorMessage error={signIn.error} />
        <Button className="min-h-11" disabled={!isConfigured || signIn.isPending}>
          <LogIn aria-hidden="true" />
          {signIn.isPending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      </CardContent>
    </Card>
  );
}
