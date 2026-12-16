import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import TournamentTeamPlayerForm from "../TournamentTeamPlayerForm";
import { resolveManagementNavigation } from "../../components/managementNavigation";

export default async function TournamentTeamPlayerNew({ searchParams }) {
    const navigation = resolveManagementNavigation(
        await searchParams,
        "/next_panel/tournament-team-players",
        "Back to Tournament Team Players"
    );

    return (
        <div className="container-fluid">
            <div className="row g-4">
                <div className="col-12">
                    <div className="bg-white rounded-4 shadow-sm p-4 mb-4">
                        <Link href={navigation.href} className="btn btn-sm btn-outline-secondary mb-3" data-back-to-button="">
                            <ArrowLeft size={16} className="me-2" /> {navigation.label}
                        </Link>
                        <h1 className="h4 mb-0">Add Tournament Team Players</h1>
                        <p className="text-muted mb-0">Choose a tournament team, then select one or more eligible players to add.</p>
                    </div>
                </div>

                <div className="col-12">
                    <div className="bg-white rounded-4 shadow-sm p-4">
                        <Suspense fallback={<div className="text-center py-4">Loading...</div>}>
                            <TournamentTeamPlayerForm returnTo={navigation.href} />
                        </Suspense>
                    </div>
                </div>
            </div>
        </div>
    );
}
