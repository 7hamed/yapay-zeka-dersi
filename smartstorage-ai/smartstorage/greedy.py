"""Deterministic greedy baseline (SPEC_v2 §12) with prune pass [v2/C16].

Ratio greedy is a baseline, not an optimality proof.
"""
from __future__ import annotations

import heapq
import time

from .models import OptimizationResult, Problem
from .scoring import PlanState, build_result


def greedy_plan(problem: Problem, prune: bool = True) -> tuple[tuple[int, ...], dict]:
    """Return (plan, diagnostics). The plan is always a valid assignment; it
    may miss the goal (then the caller reports it as not feasible)."""
    n = problem.n_files
    goal = problem.preferences.goal_bytes
    plan = [0] * n
    diag = {"selected": 0, "pruned": 0, "considered": 0}
    if goal <= 0:
        return tuple(plan), diag

    state = PlanState(problem, plan)
    heap = []

    def rank(i, j):
        gain, cost, ok = state.try_changes([(i, j)])
        useful = min(goal, gain) - state.gain
        if useful <= 0 or not ok:
            return None
        delta = cost - state.cost
        # Nonpositive marginal costs come first. For positive costs minimize
        # cost per useful byte, equivalent to maximizing useful gain per cost.
        return (delta if delta <= 0 else delta / useful, -useful, i, j)

    def enqueue(i):
        for j in range(1, len(problem.candidates[i])):
            item = rank(i, j)
            if item is not None:
                heapq.heappush(heap, (item, state.choice[i]))
                diag["considered"] += 1

    for i in range(n):
        enqueue(i)
    # Increasing pressure and shrinking useful gain can only worsen a queued
    # rank. Refresh the leader lazily, invalidating changed files separately.
    while heap and state.gain < goal:
        (_, _, i, j), previous = heapq.heappop(heap)
        if state.choice[i] != previous:
            continue
        current = rank(i, j)
        if current is None:
            continue
        if heap and current > heap[0][0]:
            heapq.heappush(heap, (current, previous))
            continue
        state.apply([(i, j)])
        diag["selected"] += 1
        if state.gain < goal:
            enqueue(i)  # e.g. upgrade compression to a full move if needed

    if prune and state.feasible:
        chosen = [i for i, j in enumerate(state.choice) if j]
        chosen.sort(key=lambda i: -problem.candidates[i][state.choice[i]].total_cost)
        for i in chosen:
            gain, cost, ok = state.try_changes([(i, 0)])
            if ok and gain >= goal and cost <= state.cost:
                state.apply([(i, 0)])
                diag["pruned"] += 1
    return tuple(state.choice), diag


def greedy(problem: Problem, prune: bool = True) -> OptimizationResult:
    t0 = time.perf_counter()
    plan, diag = greedy_plan(problem, prune=prune)
    ms = (time.perf_counter() - t0) * 1000
    return build_result(problem, "greedy", plan, ms, diag["considered"], None,
                        diagnostics=diag)
