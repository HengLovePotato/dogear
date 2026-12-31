import type { Metadata } from 'next';
import { SettingsForm } from '@/components/settings-form';
import { Card, PageHeader } from '@/components/ui';
import { requireUser } from '@/server/auth/current-user';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader title="Settings" description={user.email} />
      <Card>
        <SettingsForm name={user.name} timezone={user.timezone} />
      </Card>
    </>
  );
}
