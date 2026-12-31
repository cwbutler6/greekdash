import { Suspense } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import MembersClient from './members-client';
import { requireChapterAdmin } from '@/lib/auth';
import BulkMemberOperationsClient from './bulk-operations-client';
import { getNewMemberPlanNames } from '@/lib/new-member-dues';

interface MembersPageProps {
  params: Promise<{ chapterSlug: string }>;
  searchParams: Promise<{ highlight?: string | string[] }>;
}

export default async function MembersPage({ params, searchParams }: MembersPageProps) {
  const { chapterSlug } = await params;
  // The invites page links here with the email of the person to show
  const { highlight } = await searchParams;
  const { membership } = await requireChapterAdmin(chapterSlug);
  const newMemberPlans = await getNewMemberPlanNames(membership.chapterId);

  return (
    <div className="container mx-auto py-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Member Management</h1>
        <p className="text-muted-foreground">
          Manage your chapter members, roles, and perform bulk operations
        </p>
      </div>

      <Tabs defaultValue="members" className="space-y-6">
        <TabsList>
          <TabsTrigger value="members">Members List</TabsTrigger>
          <TabsTrigger value="bulk">Bulk Operations</TabsTrigger>
        </TabsList>
        
        <TabsContent value="members">
          <Suspense fallback={<div>Loading members...</div>}>
            <MembersClient
              chapterSlug={chapterSlug}
              viewerIsOwner={membership.role === 'OWNER'}
              viewerMembershipId={membership.id}
              newMemberPlans={newMemberPlans}
              initialSearch={typeof highlight === 'string' ? highlight : ''}
            />
          </Suspense>
        </TabsContent>
        
        <TabsContent value="bulk">
          <Suspense fallback={<div>Loading bulk operations...</div>}>
            <BulkMemberOperationsClient chapterSlug={chapterSlug} viewerMembershipId={membership.id} />
          </Suspense>
        </TabsContent>
      </Tabs>
    </div>
  );
}
