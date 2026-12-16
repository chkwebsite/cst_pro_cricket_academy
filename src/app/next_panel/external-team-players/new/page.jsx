import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import ExternalTeamPlayerForm from "../ExternalTeamPlayerForm";

export default function NewExternalTeamPlayerPage() {
    return (
        <div className="container-fluid">
            <div className="row g-4">
                <div className="col-12">
                    <div className="bg-white rounded-4 shadow-sm p-4">
                        <Link href="/next_panel/external-team-players" className="btn btn-sm btn-outline-secondary mb-3" data-back-to-button="">
                            <ArrowLeft size={16} className="me-2" /> Back to External Team Players
                        </Link>
                        <h1 className="h4 mb-1">Add External Team Player</h1>
                        <p className="text-muted mb-0">Assign an external player to a team and optionally link them to a tournament or match.</p>
                    </div>
                </div>
                <div className="col-12">
                    <div className="bg-white rounded-4 shadow-sm p-4">
                        <ExternalTeamPlayerForm />
                    </div>
                </div>
            </div>
        </div>
    );
}
