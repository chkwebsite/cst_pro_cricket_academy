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
    showBranch = true,
    compact = false,
    hideLabels = false,
    colClass = "",
    idPrefix = "organization",
}) {
    if (!me.ready || ![ROLES.SUPER, ROLES.ACADEMY, ROLES.BRANCH].includes(me.role)) {
        return null;
    }

    const isSuperAdmin = me.role === ROLES.SUPER;
    const isBranchAdmin = me.role === ROLES.BRANCH;
    const selectedAcademyId = isSuperAdmin ? academyId : (me.academyId ?? "");
    const selectedBranchId = isBranchAdmin ? (me.branchId ?? "") : branchId;
    const selectedAcademy = academies.find(
        (academy) => Number(academy.id) === Number(selectedAcademyId)
    );
    const selectedBranch = branches.find(
        (branch) => Number(branch.id) === Number(selectedBranchId)
    );
    const branchOptions = branches.filter(
        (branch) => !selectedAcademyId || inAcademy(branch, selectedAcademyId)
    );

    const wrapperClass = colClass || "flex-grow-1";
    const wrapperStyle = colClass ? undefined : { flex: "1 1 180px", minWidth: "180px", maxWidth: "250px" };
    const selectClass = compact ? "form-select form-select-sm" : "form-select";
    const inputGroupClass = compact ? "input-group input-group-sm" : "input-group";

    return (
        <>
            <div className={wrapperClass} style={wrapperStyle}>
                {!hideLabels && (
                    <label htmlFor={`${idPrefix}-academy-filter`} className="form-label small fw-semibold text-muted mb-1">Academy</label>
                )}
                <div className={inputGroupClass}>
                    <span className="input-group-text bg-light text-muted">
                        <Building2 size={compact ? 14 : 16} aria-hidden="true" />
                    </span>
                    <select
                        className={selectClass}
                        id={`${idPrefix}-academy-filter`}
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

            {showBranch && (
                <div className={wrapperClass} style={wrapperStyle}>
                    {!hideLabels && (
                        <label htmlFor={`${idPrefix}-branch-filter`} className="form-label small fw-semibold text-muted mb-1">Branch</label>
                    )}
                    <div className={inputGroupClass}>
                        <span className="input-group-text bg-light text-muted">
                            <GitBranch size={compact ? 14 : 16} aria-hidden="true" />
                        </span>
                        <select
                            className={selectClass}
                            id={`${idPrefix}-branch-filter`}
                            value={selectedBranchId}
                            disabled={isBranchAdmin}
                            onChange={(event) => onBranchChange(event.target.value)}
                            aria-label="Filter by branch"
                        >
                            {isBranchAdmin ? (
                                <option value={selectedBranchId}>
                                    {selectedBranch?.branch_name || me.branchName || "Assigned Branch"}
                                </option>
                            ) : (
                                <>
                                    <option value="">All Branches</option>
                                    {branchOptions.map((branch) => (
                                        <option key={branch.id} value={branch.id}>
                                            {branch.branch_name}{!selectedAcademyId && branch.academy_name ? ` (${branch.academy_name})` : ""}
                                        </option>
                                    ))}
                                </>
                            )}
                        </select>
                    </div>
                </div>
            )}
        </>
    );
}
