"use client";

import { Building2, GitBranch } from "lucide-react";
import { ROLES } from "../teams/useCurrentUser";
import { inAcademy } from "../teams/useOrgOptions";

export default function OrganizationScopeFilters({
    me,
    academies,
    branches,
    academyId,
    branchId,
    onAcademyChange,
    onBranchChange,
}) {
    if (!me.ready || ![ROLES.SUPER, ROLES.ACADEMY, ROLES.BRANCH].includes(me.role)) {
        return null;
    }

    const isSuperAdmin = me.role === ROLES.SUPER;
    const selectedAcademyId = isSuperAdmin ? academyId : (me.academyId ?? "");
    const selectedAcademy = academies.find(
        (academy) => Number(academy.id) === Number(selectedAcademyId)
    );
    const branchOptions = branches.filter(
        (branch) => !selectedAcademyId || inAcademy(branch, selectedAcademyId)
    );

    return (
        <>
            <div className="flex-grow-1" style={{ minWidth: "200px", maxWidth: "300px" }}>
                <label htmlFor="organization-academy-filter" className="form-label small fw-semibold text-muted mb-1">Academy</label>
                <div className="input-group">
                    <span className="input-group-text bg-light text-muted">
                        <Building2 size={16} aria-hidden="true" />
                    </span>
                    <select
                        className="form-select"
                        id="organization-academy-filter"
                        value={selectedAcademyId}
                        disabled={!isSuperAdmin}
                        onChange={(event) => onAcademyChange(event.target.value)}
                        aria-label="Filter by academy"
                    >
                        {isSuperAdmin ? (
                            <>
                                <option value="">All Academies</option>
                                {academies.map((academy) => (
                                    <option key={academy.id} value={academy.id}>
                                        {academy.academy_name}
                                    </option>
                                ))}
                            </>
                        ) : (
                            <option value={selectedAcademyId}>
                                {selectedAcademy?.academy_name || me.academyName || "Assigned Academy"}
                            </option>
                        )}
                    </select>
                </div>
            </div>

            <div className="flex-grow-1" style={{ minWidth: "200px", maxWidth: "300px" }}>
                <label htmlFor="organization-branch-filter" className="form-label small fw-semibold text-muted mb-1">Branch</label>
                <div className="input-group">
                    <span className="input-group-text bg-light text-muted">
                        <GitBranch size={16} aria-hidden="true" />
                    </span>
                    <select
                        className="form-select"
                        id="organization-branch-filter"
                        value={branchId}
                        onChange={(event) => onBranchChange(event.target.value)}
                        aria-label="Filter by branch"
                    >
                        <option value="">All Branches</option>
                        {branchOptions.map((branch) => (
                            <option key={branch.id} value={branch.id}>
                                {branch.branch_name}{branch.academy_name ? ` (${branch.academy_name})` : ""}
                            </option>
                        ))}
                    </select>
                </div>
            </div>
        </>
    );
}
