import { AddressWheel } from "@/components/AddressWheel";
import { Rule } from "@/components/GuideLines";
import { COLUMN, Heading, PADDING, Text } from "@/components/Section";

// Which mail services work. The address in the middle of the wheel sits between two guide lines.
export function Addresses() {
  return (
    <section>
      <div className="h-12 sm:h-16" />
      <Rule columns={2} />
      <div className={`${COLUMN} grid lg:grid-cols-2`}>
        <div
          className={`${PADDING} flex flex-col justify-center py-10 sm:py-12`}
        >
          <Heading lead="Keep the address">you already have.</Heading>
          <Text className="mt-4 max-w-96!">
            Pick your provider or just type your address. Your own domain works
            too, and more services are coming soon.
          </Text>
        </div>
        <div className="-mx-5 sm:-mx-10 lg:hidden">
          <Rule />
        </div>
        <div className="relative min-h-68 lg:-ml-px">
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-px bg-sheet-line max-lg:hidden"
          />
          <div className="absolute inset-x-0 top-[calc(50%-1.875rem)]">
            <Rule inside />
          </div>
          <div className="absolute inset-x-0 top-[calc(50%+1.875rem)]">
            <Rule inside />
          </div>
          <AddressWheel />
        </div>
      </div>
      <Rule columns={2} />
    </section>
  );
}
