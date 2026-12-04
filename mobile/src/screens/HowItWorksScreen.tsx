import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  ArrowRight, Bot, CheckCircle2, Clock, Compass, Cpu, Gauge, IndianRupee, Leaf, Lightbulb, RefreshCw, Route, Scale,
  ShieldCheck,
} from 'lucide-react-native';
import { colors } from '../theme';
import { Button, Card, Screen, Section, styles, text } from '../components/Primitives';

const PIPELINE = [
  { title: 'Route', Icon: Compass },
  { title: 'Traffic', Icon: Gauge },
  { title: 'Recompute', Icon: RefreshCw },
  { title: 'Compare', Icon: Scale },
  { title: 'Gate', Icon: ShieldCheck },
  { title: 'Explain', Icon: Lightbulb },
];
const STEPS = [
  { Icon: Clock, label: 'Extract time' },
  { Icon: IndianRupee, label: 'Calculate direct cost' },
  { Icon: Leaf, label: 'Quantify emissions' },
];
const SOURCES = [
  { Icon: Route, label: 'Car, two-wheeler, cycling', value: 'Google Maps' },
  { Icon: Compass, label: 'Bus and metro', value: 'Estimated' },
  { Icon: Gauge, label: 'Traffic surge', value: 'Simulated' },
  { Icon: Leaf, label: 'Emissions', value: 'ICCT / CAFE factors' },
  { Icon: Cpu, label: 'Decision engine', value: 'Deterministic' },
  { Icon: Bot, label: 'Explanation', value: 'Grounded AI' },
];

export function HowItWorksScreen() {
  const navigation = useNavigation<any>();
  return (
    <Screen>
      <Card variant="light">
        <Text style={text.accent}>ARCHITECTURE</Text>
        <Text style={[text.title, { fontSize: 20 }]}>
          Your route stays the same.{'\n'}
          <Text style={{ color: colors.green }}>The decision doesn't.</Text>
        </Text>
        <Button title="Launch Trip Workspace" variant="primary" Icon={ArrowRight} onPress={() => navigation.navigate('TripWorkspace')} />
      </Card>
      <Section title="PIPELINE EXECUTION">
        <View style={styles.wrap}>
          {PIPELINE.map(({ title, Icon }, index) => (
            <View key={title} style={styles.chip}>
              <Icon size={14} color={colors.green} />
              <Text style={text.strong}>{index + 1}. {title}</Text>
            </View>
          ))}
        </View>
      </Section>
      <Section title="DETERMINISTIC ENGINE" aside="Code / Math">
        <Text style={text.body}>Whether to switch modes is calculated by a dual-gate policy before any AI prompt is built.</Text>
        <View style={styles.box}>
          <Text style={text.accent}>score = 0.45(min/10) + 0.30(₹/20) + 0.25(g/200)</Text>
          <Text style={text.muted}>lower is better • gate = 0.15 better</Text>
          <Text style={text.muted}>AND (time ≥ 5 min OR cost ≥ ₹15 OR co2 ≥ 100 g)</Text>
        </View>
        {STEPS.map(({ Icon, label }) => (
          <View key={label} style={styles.row}>
            <Icon size={14} color={colors.green} />
            <Text style={text.body}>{label}</Text>
          </View>
        ))}
      </Section>
      <Section title="GROUNDED AI LAYER" aside="LLM">
        <Text style={text.body}>
          AI explains the decision but cannot make or alter it. Narration that changes the winner or invents a number is
          replaced by a template.
        </Text>
        <View style={styles.row}>
          <CheckCircle2 size={16} color={colors.purple} />
          <Text style={text.strong}>Objection handling</Text>
        </View>
      </Section>
      <Section title="DATA SOURCES & TRANSPARENCY">
        {SOURCES.map(({ Icon, label, value }) => (
          <View key={label} style={styles.between}>
            <View style={styles.row}>
              <Icon size={13} color={colors.muted} />
              <Text style={text.body}>{label}</Text>
            </View>
            <Text style={text.accent}>{value}</Text>
          </View>
        ))}
      </Section>
    </Screen>
  );
}
