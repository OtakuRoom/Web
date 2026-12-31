import { shallowReadonly, shallowRef } from 'vue'

export type PersonalScope = Readonly<{ kind: 'account' | 'anonymous'; key: string }>

const active = shallowRef<PersonalScope>()
export const personalScope = shallowReadonly(active)

export function retirePersonalScope() {
  active.value = undefined
}

export function setPersonalScope(kind: PersonalScope['kind'], key = '') {
  if (kind === 'account' && !key) return retirePersonalScope()
  const identity = kind === 'anonymous' ? '' : key
  if (active.value?.kind === kind && active.value.key === identity) return
  active.value = Object.freeze({ kind, key: identity })
}

export function personalStorageKey(base: string, scope: PersonalScope) {
  return base + ':scope-v1:' + JSON.stringify([scope.kind, scope.key])
}

export function personalViewMarker() {
  const scope = personalScope.value
  return scope && personalStorageKey('view', scope)
}

export function personalViewMatches(marker: unknown) {
  const owner = personalViewMarker()
  return owner !== undefined && marker === owner
}
