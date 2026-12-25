function rosterPlan(members, activeIds, _allowed, unknownCount = 0) {
  const present = new Set(members.map(m => m.id))
  return {
    empty: present.size === 0 && unknownCount === 0,
    add: members.filter(m => !activeIds.has(m.id)),
    remove: [...activeIds].filter(id => !present.has(id))
  }
}

module.exports = { rosterPlan }
