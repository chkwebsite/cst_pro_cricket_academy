"use client";

import { Award, BarChart3, Shield, Swords, Trophy, Users } from "lucide-react";
import { useCallback, useState } from "react";
import styles from "../match-management/MatchManagementTabs.module.css";
import WorkspaceMobileTabs from "../components/WorkspaceMobileTabs";
import TournamentsPage from "../tournaments/page";
import TournamentTeamsPage from "../tournament-teams/page";
import TournamentTeamPlayersPage from "../tournament-team-players/page";
import TournamentMatchesPage from "../tournament-matches/page";
import TournamentStandingsPage from "../tournament-standings/page";
import TournamentResultsPage from "../tournament-results/page";

const tabs = [
    { id: "tournaments", label: "Tournaments", Icon: Trophy, Page: TournamentsPage },
    { id: "teams", label: "Tournament Teams", Icon: Shield, Page: TournamentTeamsPage },
    { id: "team-players", label: "Team Players", Icon: Users, Page: TournamentTeamPlayersPage },
    { id: "matches", label: "Fixtures & Matches", Icon: Swords, Page: TournamentMatchesPage },
    { id: "standings", label: "Points & Standings", Icon: BarChart3, Page: TournamentStandingsPage },
    { id: "results", label: "Results & Win List", Icon: Award, Page: TournamentResultsPage },
];

export default function TournamentManagementTabs() {
    const [activeTab, setActiveTab] = useState(tabs[0].id);
    const [tournamentTeamsIntent, setTournamentTeamsIntent] = useState(null);
    const [teamPlayersIntent, setTeamPlayersIntent] = useState(null);
    const [tournamentMatchesIntent, setTournamentMatchesIntent] = useState(null);
    const [tournamentStandingsIntent, setTournamentStandingsIntent] = useState(null);
    const active = tabs.find((tab) => tab.id === activeTab) || tabs[0];
    const activeIndex = tabs.findIndex((tab) => tab.id === active.id);
    const ActivePage = active.Page;

    const openTournamentTeams = useCallback((tournament) => {
        setTournamentTeamsIntent({ tournamentId: String(tournament.id) });
        setActiveTab("teams");
    }, []);

    const openTeamPlayers = useCallback((tournamentId, teamId) => {
        setTeamPlayersIntent({
            tournamentId: String(tournamentId),
            teamId: String(teamId),
        });
        setActiveTab("team-players");
    }, []);

    const openTournamentMatches = useCallback((tournament) => {
        setTournamentMatchesIntent({ tournamentId: String(tournament.id) });
        setActiveTab("matches");
    }, []);

    const openTournamentStandings = useCallback((tournament) => {
        setTournamentStandingsIntent({ tournamentId: String(tournament.id) });
        setActiveTab("standings");
    }, []);

    const consumeTournamentTeamsIntent = useCallback(() => setTournamentTeamsIntent(null), []);
    const consumeTeamPlayersIntent = useCallback(() => setTeamPlayersIntent(null), []);
    const consumeTournamentMatchesIntent = useCallback(() => setTournamentMatchesIntent(null), []);
    const consumeTournamentStandingsIntent = useCallback(() => setTournamentStandingsIntent(null), []);

    const activePageProps = active.id === "tournaments"
        ? {
            onOpenTournamentTeams: openTournamentTeams,
            onOpenTeamPlayers: openTeamPlayers,
            onOpenTournamentMatches: openTournamentMatches,
            onOpenTournamentStandings: openTournamentStandings,
        }
        : active.id === "teams"
        ? {
            initialTournamentId: tournamentTeamsIntent?.tournamentId,
            onInitialTournamentApplied: consumeTournamentTeamsIntent,
        }
        : active.id === "team-players"
        ? {
            initialFilters: teamPlayersIntent,
            onInitialFiltersApplied: consumeTeamPlayersIntent,
        }
        : active.id === "matches"
        ? {
            initialTournamentId: tournamentMatchesIntent?.tournamentId,
            onInitialTournamentApplied: consumeTournamentMatchesIntent,
        }
        : active.id === "standings"
        ? {
            initialTournamentId: tournamentStandingsIntent?.tournamentId,
            onInitialTournamentApplied: consumeTournamentStandingsIntent,
        }
        : {};

    return (
        <>
        <section className="container-fluid mb-3">
            <div className={`border rounded-4 bg-white overflow-hidden ${styles.workspace}`}>
                <header className={`d-flex flex-wrap justify-content-between align-items-center gap-3 px-3 px-lg-4 py-3 py-lg-4 border-bottom ${styles.header}`}>
                    <div>
                        <h2 className="h4 mb-1">Tournament Management</h2>
                        <p className="text-muted small mb-0">
                            Manage tournament setup, squads, fixtures, standings, and results.
                        </p>
                    </div>
                    <span className="badge rounded-pill text-primary bg-primary-subtle border border-primary-subtle px-3 py-2">
                        Step {String(activeIndex + 1).padStart(2, "0")} / {String(tabs.length).padStart(2, "0")}
                    </span>
                    <WorkspaceMobileTabs tabs={tabs} activeTabId={activeTab} onSelect={setActiveTab} />
                </header>

                <nav className={`px-3 px-lg-4 py-3 border-bottom ${styles.stepNav} ${styles.desktopStepNav}`} role="tablist" aria-label="Tournament management steps">
                    <div className={styles.stepperSix}>
                        {tabs.map(({ id, label, Icon }, index) => {
                            const selected = activeTab === id;
                            return (
                                <div className={`${styles.stepItem} ${index < activeIndex ? styles.stepReached : ""}`} key={id}>
                                    <button
                                        id={`tournament-management-tab-${id}`}
                                        type="button"
                                        role="tab"
                                        aria-selected={selected}
                                        aria-controls={`tournament-management-panel-${id}`}
                                        className={`${styles.stepButton} ${selected ? styles.stepButtonActive : ""}`}
                                        onClick={() => setActiveTab(id)}
                                    >
                                        <span className={styles.stepNumber}>{String(index + 1).padStart(2, "0")}</span>
                                        <span className={styles.stepLabel}>
                                            <Icon size={14} aria-hidden="true" />
                                            {label}
                                        </span>
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                    <div className={styles.progressSummary}>
                        <span><strong>Current step:</strong> {active.label}</span>
                        <span>{activeIndex + 1} of {tabs.length}</span>
                    </div>
                    <div className={`mt-2 ${styles.progressTrack}`} aria-hidden="true">
                        <div
                            className={styles.progressFill}
                            style={{ width: `${((activeIndex + 1) / tabs.length) * 100}%` }}
                        />
                    </div>
                </nav>

                <div
                    id={`tournament-management-panel-${active.id}`}
                    role="tabpanel"
                    aria-labelledby={`tournament-management-tab-${active.id}`}
                    className={`bg-body-tertiary p-2 p-md-3 p-xl-4 ${styles.panel}`}
                >
                    <ActivePage
                        key={active.id}
                        embeddedInTournamentManagement
                        {...activePageProps}
                    />
                </div>
            </div>
        </section>
        </>
    );
}
