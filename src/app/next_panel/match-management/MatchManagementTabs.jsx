"use client";

import {
    Activity,
    ClipboardList,
    Layers,
    Shield,
    Swords,
    Trophy,
    Users,
} from "lucide-react";
import { useCallback, useState } from "react";
import styles from "./MatchManagementTabs.module.css";
import WorkspaceMobileTabs from "../components/WorkspaceMobileTabs";
import TeamsPage from "../teams/page";
import MatchesPage from "../matches/page";
import TeamPlayersPage from "../team-players/page";
import MatchPlayersPage from "../match-players/page";
import MatchInningsPage from "../match-innings/page";
import MatchScorecardPage from "../match-scorecard/page";
import MatchBowlingScorecardPage from "../match-bowling-scorecard/page";
import MatchCenterView from "../components/MatchCenterView";

const tabs = [
    { id: "teams", label: "Teams", Icon: Shield, Page: TeamsPage },
    { id: "matches", label: "Matches", Icon: Swords, Page: MatchesPage },
    { id: "team-players", label: "Team Players", Icon: Users, Page: TeamPlayersPage },
    { id: "match-players", label: "Match Players", Icon: ClipboardList, Page: MatchPlayersPage },
    { id: "match-innings", label: "Match Innings", Icon: Layers, Page: MatchInningsPage },
    { id: "batting-scorecard", label: "Batting Scorecard", Icon: Trophy, Page: MatchScorecardPage },
    { id: "bowling-scorecard", label: "Bowling Scorecard", Icon: Activity, Page: MatchBowlingScorecardPage },
    { id: "scorecard-center", label: "Match Center", Icon: Trophy, Page: MatchCenterView },
];

export default function MatchManagementTabs() {
    const [activeTab, setActiveTab] = useState(tabs[0].id);
    const [teamFilterIntent, setTeamFilterIntent] = useState(null);
    const [teamPlayersIntent, setTeamPlayersIntent] = useState(null);
    const [matchPlayersIntent, setMatchPlayersIntent] = useState(null);
    const active = tabs.find((tab) => tab.id === activeTab) || tabs[0];
    const activeIndex = tabs.findIndex((tab) => tab.id === active.id);
    const ActivePage = active.Page;

    const openMatchesForTeam = useCallback((team) => {
        setTeamFilterIntent({ id: String(team.id), name: team.name });
        setActiveTab("matches");
    }, []);

    const openTeamPlayersForTeam = useCallback((team) => {
        setTeamPlayersIntent({ teamId: String(team.id) });
        setActiveTab("team-players");
    }, []);

    const openMatchPlayersForTeam = useCallback((match) => {
        setMatchPlayersIntent({
            matchId: String(match.matchId),
            teamId: String(match.teamId),
        });
        setActiveTab("match-players");
    }, []);

    const consumeTeamFilterIntent = useCallback(() => setTeamFilterIntent(null), []);
    const consumeTeamPlayersIntent = useCallback(() => setTeamPlayersIntent(null), []);
    const consumeMatchPlayersIntent = useCallback(() => setMatchPlayersIntent(null), []);

    const activePageProps = active.id === "teams"
        ? {
            onOpenMatchesForTeam: openMatchesForTeam,
            onOpenTeamPlayersForTeam: openTeamPlayersForTeam,
        }
        : active.id === "matches"
        ? {
            initialTeamFilter: teamFilterIntent,
            onInitialTeamFilterApplied: consumeTeamFilterIntent,
            onOpenMatchPlayersForTeam: openMatchPlayersForTeam,
        }
        : active.id === "team-players"
        ? {
            initialFilters: teamPlayersIntent,
            onInitialFiltersApplied: consumeTeamPlayersIntent,
        }
        : active.id === "match-players"
        ? {
            initialFilters: matchPlayersIntent,
            onInitialFiltersApplied: consumeMatchPlayersIntent,
        }
        : {};

    return (
        <>
        <section className="container-fluid mb-3">
            <div className={`border rounded-4 bg-white overflow-hidden ${styles.workspace}`}>
                <header className={`d-flex flex-wrap justify-content-between align-items-center gap-3 px-3 px-lg-4 py-3 py-lg-4 border-bottom ${styles.header}`}>
                    <div>
                        {/* <div className="text-primary text-uppercase fw-semibold small mb-1">Management workspace</div> */}
                        <h2 className="h4 mb-1">Match Management</h2>
                        <p className="text-muted small mb-0">Follow the steps to manage teams, matches, players, and scorecards.</p>
                    </div>
                    <span className="badge rounded-pill text-primary bg-primary-subtle border border-primary-subtle px-3 py-2">
                        Step {String(activeIndex + 1).padStart(2, "0")} / {String(tabs.length).padStart(2, "0")}
                    </span>
                    <WorkspaceMobileTabs tabs={tabs} activeTabId={active.id} onSelect={setActiveTab} />
                </header>

                <nav className={`px-3 px-lg-4 py-3 border-bottom ${styles.stepNav} ${styles.desktopStepNav}`} role="tablist" aria-label="Match management steps">
                    <div className={styles.stepper}>
                        {tabs.map(({ id, label, Icon }, index) => {
                            const selected = activeTab === id;
                            return (
                                <div className={`${styles.stepItem} ${index < activeIndex ? styles.stepReached : ""}`} key={id}>
                                    <button
                                        id={`match-management-tab-${id}`}
                                        type="button"
                                        role="tab"
                                        aria-selected={selected}
                                        aria-controls={`match-management-panel-${id}`}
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
                    id={`match-management-panel-${active.id}`}
                    role="tabpanel"
                    aria-labelledby={`match-management-tab-${active.id}`}
                    className={`bg-body-tertiary p-2 p-md-3 p-xl-4 ${styles.panel}`}
                >
                    <ActivePage key={active.id} embeddedInMatchManagement {...activePageProps} />
                </div>
            </div>
        </section>
        </>
    );
}
