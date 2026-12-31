"use client";

import { warnAboutRepeatedDues } from "@/components/members/repeated-dues-warning";
import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";

// UI Components
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, AlertTriangle, CheckCircle, XCircle, UserPlus } from "lucide-react";

type ListedPerson = { id: string; name: string | null; contactEmail: string | null };

const NOBODY = "nobody";

type PendingMember = {
  id: string;
  user: {
    id: string;
    name: string;
    email: string;
    createdAt: string;
  };
  createdAt: string;
};

export default function AdminPendingRequestsClient({ chapterSlug }: { chapterSlug: string }) {
  const { status } = useSession();
  const router = useRouter();
  
  const [pendingMembers, setPendingMembers] = useState<PendingMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // People officers added who haven't signed up, and who the officer says each request is from
  const [listed, setListed] = useState<ListedPerson[]>([]);
  const [chosen, setChosen] = useState<Record<string, string>>({});

  const listedChoice = (member: PendingMember) =>
    chosen[member.id] ??
    listed.find((person) => person.contactEmail && person.contactEmail === member.user.email?.toLowerCase())?.id ??
    NOBODY;

  // Function to check admin access
  const checkAdminAccess = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/chapters/${chapterSlug}/admin/check`);
      
      if (!response.ok) {
        if (response.status === 401) {
          // User is not authenticated
          router.push("/login");
        } else if (response.status === 403) {
          // User doesn't have admin access
          router.push(`/${chapterSlug}/portal`);
        } else {
          throw new Error("Error checking admin access");
        }
      }
    } catch (err: unknown) {
      console.error("Failed to check admin access:", err);
      setError("Failed to verify your admin permissions");
    }
  }, [chapterSlug, router]);

  // Fetch pending membership requests
  const fetchPendingRequests = useCallback(async () => {
    try {
      const response = await fetch(`/api/chapters/${chapterSlug}/admin/pending`);
      
      if (!response.ok) {
        throw new Error("Failed to fetch pending requests");
      }
      
      const data = await response.json();
      setPendingMembers(data.pendingMembers);
      setListed(data.listed);
    } catch (err: unknown) {
      console.error("Error fetching pending requests:", err);
      setError("Failed to load pending membership requests. Please try again.");
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [chapterSlug]);

  // Initial data load
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
      return;
    }

    if (status === "authenticated") {
      checkAdminAccess();
      fetchPendingRequests();
    }
  }, [status, router, checkAdminAccess, fetchPendingRequests]);

  // Handle approval of a pending request
  const approveMember = async (member: PendingMember) => {
    const memberId = member.id;
    const choice = listedChoice(member);
    setSelectedMemberId(memberId);
    setError(null);
    setSuccess(null);
    
    try {
      const response = await fetch(`/api/chapters/${chapterSlug}/members/${memberId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rosterUserId: choice === NOBODY ? null : choice }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || "Failed to approve membership request");
      }
      
      setSuccess(
        data.linked
          ? "Approved. Their dues and details from your member list are now part of their account."
          : "Membership request approved successfully"
      );
      warnAboutRepeatedDues(data.repeatedPlans);
      await fetchPendingRequests();
      router.refresh(); // Updates the count in the menu
    } catch (err: unknown) {
      console.error("Error approving membership:", err);
      setError(
        err instanceof Error 
          ? err.message 
          : "Failed to approve membership request"
      );
    } finally {
      setSelectedMemberId(null);
    }
  };

  // Handle rejection of a pending request
  const rejectMember = async (memberId: string) => {
    setSelectedMemberId(memberId);
    setError(null);
    setSuccess(null);
    
    try {
      const response = await fetch(`/api/chapters/${chapterSlug}/members/${memberId}/deny`, {
        method: "POST",
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || "Failed to reject membership request");
      }
      
      setSuccess("Membership request rejected successfully");
      await fetchPendingRequests();
      router.refresh();
    } catch (err: unknown) {
      console.error("Error rejecting membership:", err);
      setError(
        err instanceof Error 
          ? err.message 
          : "Failed to reject membership request"
      );
    } finally {
      setSelectedMemberId(null);
    }
  };

  // Handle manual refresh
  const handleRefresh = () => {
    setRefreshing(true);
    setError(null);
    fetchPendingRequests();
  };

  return (
    <div className="space-y-6">
      {error && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      
      {success && (
        <Alert className="bg-green-50 border-green-200">
          <CheckCircle className="h-4 w-4 text-green-600" />
          <AlertDescription className="text-green-700">{success}</AlertDescription>
        </Alert>
      )}
      
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Pending Membership Requests</h1>
        <Button onClick={handleRefresh} variant="outline" disabled={refreshing}>
          {refreshing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Refresh
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pending Requests</CardTitle>
          <CardDescription>
            Review and manage membership requests awaiting approval.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center items-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : pendingMembers.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No pending membership requests found.
            </div>
          ) : (
            <Table stackOnPhone>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Requested</TableHead>
                  {listed.length > 0 && <TableHead>Already on your list?</TableHead>}
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendingMembers.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell className="font-medium">{member.user.name}</TableCell>
                    <TableCell data-label="Email">{member.user.email}</TableCell>
                    <TableCell data-label="Requested">
                      {formatDistanceToNow(new Date(member.createdAt), { addSuffix: true })}
                    </TableCell>
                    {listed.length > 0 && (
                      <TableCell data-label="Already on your list?">
                        <Select
                          value={listedChoice(member)}
                          onValueChange={(value) => setChosen({ ...chosen, [member.id]: value })}
                        >
                          <SelectTrigger className="w-52 max-w-full" aria-label={`Who ${member.user.name} is on your member list`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NOBODY}>No, they&apos;re new</SelectItem>
                            {listed.map((person) => (
                              <SelectItem key={person.id} value={person.id}>
                                {[person.name, person.contactEmail].filter(Boolean).join(" · ")}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    )}
                    <TableCell>
                      <div className="flex space-x-2">
                        <Button
                          size="sm"
                          onClick={() => approveMember(member)}
                          disabled={selectedMemberId === member.id}
                          title="Approve member"
                        >
                          {selectedMemberId === member.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <UserPlus className="h-4 w-4 mr-1" />
                          )}
                          Approve
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={selectedMemberId === member.id}
                              title="Reject member"
                            >
                              {selectedMemberId === member.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <XCircle className="h-4 w-4 mr-1" />
                              )}
                              Reject
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Reject this request?</AlertDialogTitle>
                              <AlertDialogDescription>
                                {member.user.name || member.user.email} won&apos;t be able to use the chapter&apos;s
                                pages. They can ask to join again.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => rejectMember(member.id)}>
                                Reject
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
