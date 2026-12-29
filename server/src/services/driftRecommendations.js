export function buildRecommendations(findings, severitySummary, environmentType) {
  const recommendations = [];

  if (severitySummary.critical > 0) {
    const criticalPaths = findings
      .filter((finding) => finding.severity === 'Critical')
      .map((finding) => finding.path);
    recommendations.push(
      `Fix ${severitySummary.critical} Critical finding(s) before release: ${criticalPaths.join(', ')}.`
    );
  }

  if (severitySummary.warning > 0) {
    recommendations.push(
      `Review ${severitySummary.warning} Warning finding(s) and record an override reason if they are intentional.`
    );
  }

  if (severitySummary.informational > 0) {
    recommendations.push(
      `${severitySummary.informational} Informational finding(s) need no action, but confirm the values are intended for ${environmentType}.`
    );
  }

  if (severitySummary.critical === 0 && severitySummary.warning === 0) {
    recommendations.push('No blocking drift. Continue with the deployment checklist.');
  }

  return recommendations;
}
